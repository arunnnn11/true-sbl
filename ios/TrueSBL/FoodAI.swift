import AVFoundation
import Foundation
import UIKit

/// AI food scan on the Claude API, tuned for Indian food. Ported from js/ai.js.
enum FoodAI {
    static let model = "claude-opus-5-5"
    static let endpoint = URL(string: "https://api.anthropic.com/v1/messages")!

    struct ScanResult {
        var title: String
        var region: String
        var notes: String
        var assumptions: [String]
        var question: String
        var items: [FoodItem]
    }

    enum ScanError: LocalizedError {
        case message(String)
        var errorDescription: String? { if case .message(let m) = self { return m }; return nil }
    }

    static let regions: [(String, String)] = [
        ("any", "Any / mixed"), ("North Indian", "North Indian"), ("South Indian", "South Indian"),
        ("West Indian (Gujarati, Maharashtrian)", "West Indian"), ("East Indian (Bengali, Odia, Bihari)", "East Indian"),
        ("North-East Indian", "North-East Indian")
    ]

    static func buildPrompt(frameCount: Int, fromVideo: Bool, note: String, style: String, region: String) -> String {
        var l: [String] = []
        let what = fromVideo ? "\(frameCount) frames sampled in order from one short video" : (frameCount > 1 ? "\(frameCount) photos" : "photo")
        l.append("You are a registered dietitian and food scientist who specialises in Indian cuisine in every region, home cooking as well as restaurant and street food. Estimate the calories and macros of the meal in the attached \(what).")
        if fromVideo || frameCount > 1 {
            l.append("All images show the SAME meal from different angles or moments. Count each item once; do not add up the same dish seen in several frames. Use the extra angles to judge depth, bowl size and portion.")
        }
        l.append("")
        l.append("How to estimate accurately:")
        l.append("1. Identify every separate item, including sides: each katori in a thali, chutneys, pickle (achaar), papad, salad, raita, sweets, drinks. Name dishes by their usual Indian name and give regional specifics (for example Hyderabadi vs Kolkata vs Malabar biryani; Punjabi vs Udupi; Gujarati dal is sweeter; Kerala dishes often use coconut oil).")
        l.append("2. Judge portion size from references in the frame: a standard steel thali is about 28-30 cm across, a katori holds about 150 ml, a dinner plate about 26 cm, a tablespoon about 15 ml, an adult hand about 18 cm. State the grams you assumed.")
        l.append("3. Breads: count rotis, parathas, puris, naans. A plain phulka is about 30-35 g and 80-90 kcal; with ghee about 120 kcal; a plain paratha about 250 kcal; aloo paratha about 290 kcal; butter naan about 300 kcal; a puri about 100 kcal. Look for ghee or butter shine.")
        l.append("4. Rice: one katori of cooked rice is about 150 g and 195 kcal. Biryani and pulao carry extra ghee or oil.")
        l.append("5. Hidden fats matter most in Indian food. Look for an oil or ghee layer on gravies, tadka on dal, cream or malai, butter dollops, fried items (pakora, puri, samosa, vada), cashew or coconut paste. Restaurant and dhaba curries usually have 2-3 times the oil of home cooking. Add these fats into the item they belong to and mention them in cooking_fat_note.")
        l.append("6. Sweets and drinks: account for sugar syrup (gulab jamun, jalebi), sugar in chai or lassi, and fried snacks.")
        l.append("7. Be realistic, not optimistic. When unsure between two portion sizes, pick the more likely one and lower the confidence.")
        if style == "restaurant" { l.append("The user says this is restaurant, dhaba or street food: assume restaurant oil and butter levels.") }
        else if style == "home" { l.append("The user says this is home cooked: assume moderate home oil levels unless you can see more.") }
        if !region.isEmpty && region != "any" { l.append("The user usually eats \(region) Indian food; use that as a prior when a dish is ambiguous.") }
        let n = note.trimmingCharacters(in: .whitespacesAndNewlines)
        if !n.isEmpty {
            l.append("The user adds this note about the meal (trust it over what you see when they conflict): \"\(String(n.prefix(500)).replacingOccurrences(of: "\"", with: "'"))\"")
        }
        l.append("")
        l.append("If the images show no food, return an empty items array and put the reason in \"error\".")
        l.append("")
        l.append("Reply with only one JSON object, no other text, in this shape:")
        l.append("{\"dish_summary\": string, \"cuisine_region\": string, \"items\": [{\"name\": string, \"portion_desc\": string, \"grams\": number, \"kcal\": number, \"protein_g\": number, \"carbs_g\": number, \"fat_g\": number, \"fiber_g\": number, \"cooking_fat_note\": string, \"confidence\": number between 0 and 1}], \"hidden_fats_note\": string, \"assumptions\": [string], \"follow_up_question\": string, \"error\": string}")
        l.append("Example item: {\"name\": \"Dal tadka\", \"portion_desc\": \"1 katori\", \"grams\": 150, \"kcal\": 180, \"protein_g\": 8, \"carbs_g\": 20, \"fat_g\": 7, \"fiber_g\": 4, \"cooking_fat_note\": \"about 1 tsp ghee tadka\", \"confidence\": 0.75}")
        l.append("kcal for each item must roughly equal 4*protein + 4*carbs + 9*fat. follow_up_question is one short question that would most improve the estimate (for example how many rotis were eaten), or an empty string.")
        return l.joined(separator: "\n")
    }

    // MARK: request

    /// Calls the Messages API directly with the user's own key (stored in the Keychain).
    static func analyze(apiKey: String, prompt: String, jpegs: [Data]) async throws -> String {
        var content: [[String: Any]] = jpegs.map {
            ["type": "image", "source": ["type": "base64", "media_type": "image/jpeg", "data": $0.base64EncodedString()]]
        }
        content.append(["type": "text", "text": prompt])
        let body: [String: Any] = [
            "model": model,
            "max_tokens": 16000,
            "thinking": ["type": "adaptive"],
            "output_config": ["effort": "high"],
            // Server-side refusal fallback: if this model declines, the API retries on a suitable model.
            "fallbacks": "default",
            "messages": [["role": "user", "content": content]]
        ]
        var req = URLRequest(url: endpoint, timeoutInterval: 240)
        req.httpMethod = "POST"
        req.setValue("application/json", forHTTPHeaderField: "content-type")
        req.setValue(apiKey, forHTTPHeaderField: "x-api-key")
        req.setValue("2026-10-21", forHTTPHeaderField: "anthropic-version")
        req.setValue("server-side-fallback-2026-07-01", forHTTPHeaderField: "anthropic-beta")
        req.httpBody = try JSONSerialization.data(withJSONObject: body)

        let (data, resp): (Data, URLResponse)
        do { (data, resp) = try await URLSession.shared.data(for: req) }
        catch is CancellationError { throw ScanError.message("Scan cancelled.") }
        catch let e as URLError where e.code == .cancelled { throw ScanError.message("Scan cancelled.") }
        catch let e as URLError where e.code == .notConnectedToInternet { throw ScanError.message("You are offline. AI scans need internet; quick add works offline.") }
        catch { throw ScanError.message("Network error: \(error.localizedDescription)") }

        let status = (resp as? HTTPURLResponse)?.statusCode ?? 0
        let json = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any] ?? [:]
        guard (200..<300).contains(status) else {
            let msg = ((json["error"] as? [String: Any])?["message"] as? String) ?? "HTTP \(status)"
            switch status {
            case 401: throw ScanError.message("Your API key was rejected. Check it in Settings.")
            case 429: throw ScanError.message("Rate limited by the API. Wait a minute and try again.")
            case 529: throw ScanError.message("Claude is overloaded right now. Try again shortly.")
            default: throw ScanError.message("Claude API error: \(msg)")
            }
        }
        if (json["stop_reason"] as? String) == "refusal" { throw ScanError.message("Claude declined to analyse this image.") }
        let blocks = json["content"] as? [[String: Any]] ?? []
        let text = blocks.filter { ($0["type"] as? String) == "text" }.compactMap { $0["text"] as? String }.joined(separator: "\n")
        guard !text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty else { throw ScanError.message("Claude returned an empty answer. Try again.") }
        return text
    }

    // MARK: parsing

    static func extractJSON(_ s: String) -> Any? {
        func parse(_ t: Substring) -> Any? { try? JSONSerialization.jsonObject(with: Data(t.utf8)) }
        if let j = parse(Substring(s)) { return j }
        if let r = s.range(of: "```(?:json)?\\s*([\\s\\S]*?)```", options: .regularExpression) {
            let inner = s[r].replacingOccurrences(of: "```json", with: "").replacingOccurrences(of: "```", with: "")
            if let j = parse(Substring(inner)) { return j }
        }
        if let a = s.firstIndex(of: "{"), let b = s.lastIndex(of: "}"), a < b { return parse(s[a...b]) }
        return nil
    }

    private static func num(_ v: Any?) -> Double {
        if let d = v as? Double { return d }
        if let i = v as? Int { return Double(i) }
        if let n = v as? NSNumber { return n.doubleValue }
        if let s = v as? String { return Double(s.replacingOccurrences(of: ",", with: ".")) ?? 0 }
        return 0
    }
    private static func str(_ v: Any?, _ max: Int) -> String {
        guard let s = v as? String else { return "" }
        return String(s.replacingOccurrences(of: "\n", with: " ").trimmingCharacters(in: .whitespaces).prefix(max))
    }

    static func normalize(_ text: String) throws -> ScanResult {
        guard let any = extractJSON(text) else { throw ScanError.message("The AI reply was not valid JSON.") }
        let j = any as? [String: Any] ?? [:]
        let list = (j["items"] as? [[String: Any]]) ?? (any as? [[String: Any]]) ?? []
        let items: [FoodItem] = list.map { it in
            let p = max(0, num(it["protein_g"] ?? it["protein"]))
            let c = max(0, num(it["carbs_g"] ?? it["carbs"]))
            let f = max(0, num(it["fat_g"] ?? it["fat"]))
            var kcal = max(0, num(it["kcal"] ?? it["calories"]))
            if kcal <= 0 { kcal = Logic.macroKcal(p, c, f) }
            let name = str(it["name"], 80)
            return FoodItem(name: name.isEmpty ? "Unknown item" : name,
                            portion: str(it["portion_desc"] ?? it["portion"], 80),
                            grams: max(0, num(it["grams"]).rounded()), kcal: kcal.rounded(),
                            protein: (p * 10).rounded() / 10, carbs: (c * 10).rounded() / 10, fat: (f * 10).rounded() / 10,
                            fiber: (max(0, num(it["fiber_g"] ?? it["fiber"])) * 10).rounded() / 10,
                            note: str(it["cooking_fat_note"] ?? it["note"], 140),
                            confidence: min(1, max(0, it["confidence"] == nil ? 0.6 : num(it["confidence"]))))
        }
        if items.isEmpty {
            let err = str(j["error"], 200)
            throw ScanError.message(err.isEmpty ? "No food was recognised. Try a clearer photo." : err)
        }
        let title = str(j["dish_summary"] ?? j["title"], 100)
        return ScanResult(title: title.isEmpty ? String(items.map(\.name).joined(separator: ", ").prefix(100)) : title,
                          region: str(j["cuisine_region"], 60), notes: str(j["hidden_fats_note"], 300),
                          assumptions: ((j["assumptions"] as? [Any]) ?? []).prefix(6).map { str($0, 200) }.filter { !$0.isEmpty },
                          question: str(j["follow_up_question"], 200), items: items)
    }

    // MARK: media

    /// Downscale to a JPEG (max side 1280 px).
    static func jpeg(_ image: UIImage, maxSide: CGFloat = 1280, quality: CGFloat = 0.85) -> Data? {
        let s = image.size
        let scale = min(1, maxSide / max(s.width, s.height))
        let size = CGSize(width: max(1, (s.width * scale).rounded()), height: max(1, (s.height * scale).rounded()))
        let format = UIGraphicsImageRendererFormat.default()
        format.scale = 1
        let out = UIGraphicsImageRenderer(size: size, format: format).image { _ in image.draw(in: CGRect(origin: .zero, size: size)) }
        return out.jpegData(compressionQuality: quality)
    }

    /// Evenly spaced frames from a video, so every katori is seen once.
    static func sampleFrames(url: URL, count: Int = 6) async throws -> [Data] {
        let asset = AVURLAsset(url: url)
        let duration = try await asset.load(.duration).seconds
        let gen = AVAssetImageGenerator(asset: asset)
        gen.appliesPreferredTrackTransform = true
        gen.maximumSize = CGSize(width: 1024, height: 1024)
        gen.requestedTimeToleranceBefore = CMTime(seconds: 0.2, preferredTimescale: 600)
        gen.requestedTimeToleranceAfter = CMTime(seconds: 0.2, preferredTimescale: 600)
        let n = max(1, min(count, 10))
        let times: [Double] = duration.isFinite && duration > 0
            ? (0..<n).map { max(0, min(duration - 0.05, duration * (Double($0) + 0.5) / Double(n))) }
            : [0]
        var out: [Data] = []
        for t in times {
            let (cg, _) = try await gen.image(at: CMTime(seconds: t, preferredTimescale: 600))
            if let d = jpeg(UIImage(cgImage: cg), maxSide: 1024, quality: 0.82) { out.append(d) }
        }
        if out.isEmpty { throw ScanError.message("This video could not be read. Try one recorded on your phone.") }
        return out
    }
}
