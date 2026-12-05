import AVFoundation
import PhotosUI
import SwiftUI
import UniformTypeIdentifiers

struct FuelView: View {
    @EnvironmentObject var store: AppStore
    @State private var day = Logic.dateKey(Date())
    @State private var showScan = false
    @State private var editing: FoodEntry? = nil

    var body: some View {
        let s = store.state
        let tot = Logic.dayTotals(s.foods, day)
        let isToday = day == Logic.dateKey(Date())
        ScrollView {
            VStack(alignment: .leading, spacing: 14) {
                Text("Foodmaxxing with an AI scanner tuned for Indian food: thalis, rotis, ghee, the lot. Bench is built in the kitchen.")
                    .foregroundStyle(Color.muted)
                HStack {
                    Button { shift(-1) } label: { Image(systemName: "chevron.left") }.buttonStyle(GhostButtonStyle())
                    Spacer()
                    Text(dayLabel(day)).font(.title2.weight(.bold)).fontDesign(.serif)
                    Spacer()
                    Button { shift(1) } label: { Image(systemName: "chevron.right") }.buttonStyle(GhostButtonStyle()).disabled(isToday)
                }
                Card {
                    MacroBars(totals: tot, targets: s.settings.targets)
                    Text(fuelLine(tot, s.settings.targets) + " Fibre \(Int(tot.fiber.rounded())) g.").font(.footnote).foregroundStyle(Color.muted)
                }
                HStack(spacing: 10) {
                    Button { showScan = true } label: {
                        Label("AI scan", systemImage: "camera.fill").frame(maxWidth: .infinity).padding(.vertical, 10)
                    }
                    .buttonStyle(PrimaryButtonStyle())
                    Button { editing = FoodEntry(day: day, meal: Meal.forNow(), source: "quick") } label: {
                        Label("Quick add", systemImage: "list.bullet").frame(maxWidth: .infinity).padding(.vertical, 10)
                    }
                    .buttonStyle(GhostButtonStyle())
                }
                ForEach(Meal.allCases) { meal in
                    let entries = s.foods.filter { $0.day == day && $0.meal == meal }.sorted { $0.t < $1.t }
                    SectionTitle(text: meal.label, trailing: "\(Int(entries.reduce(0) { $0 + Logic.sum($1.items).kcal })) kcal")
                    if entries.isEmpty {
                        Card { Text("Nothing logged.").font(.subheadline).foregroundStyle(Color.muted) }
                    }
                    ForEach(entries) { f in
                        Button { editing = f } label: { foodRow(f) }.buttonStyle(.plain)
                    }
                }
            }
            .padding()
        }
        .screenBackground()
        .navigationTitle("Fuel")
        .sheet(isPresented: $showScan) { ScanView(day: day) }
        .sheet(item: $editing) { f in FoodEditorView(entry: f) }
    }

    func shift(_ d: Int) {
        guard let cur = Logic.parseDateKey(day), let n = Calendar.current.date(byAdding: .day, value: d, to: cur) else { return }
        if n <= Date() { day = Logic.dateKey(n) }
    }

    func foodRow(_ f: FoodEntry) -> some View {
        let t = Logic.sum(f.items)
        return Card(padding: 12) {
            HStack {
                VStack(alignment: .leading, spacing: 2) {
                    Text(f.title.isEmpty ? f.items.map(\.name).joined(separator: ", ") : f.title).font(.headline).lineLimit(2)
                    Text("\(Int(t.kcal)) kcal · P \(Int(t.protein)) · C \(Int(t.carbs)) · F \(Int(t.fat))" + (f.source == "ai" ? " · AI" : ""))
                        .font(.caption).foregroundStyle(Color.muted)
                    Text(f.items.map { $0.name + ($0.mult != 1 ? " x" + Logic.fmt($0.mult, 2) : "") }.joined(separator: ", "))
                        .font(.caption2).foregroundStyle(Color.muted).lineLimit(2)
                }
                Spacer()
                Image(systemName: "chevron.right").foregroundStyle(Color.muted)
            }
        }
    }
}

// MARK: - AI scan

struct Movie: Transferable {
    let url: URL
    static var transferRepresentation: some TransferRepresentation {
        FileRepresentation(contentType: .movie) { m in SentTransferredFile(m.url) } importing: { received in
            let dest = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString + "." + received.file.pathExtension)
            try FileManager.default.copyItem(at: received.file, to: dest)
            return Movie(url: dest)
        }
    }
}

struct ScanView: View {
    @EnvironmentObject var store: AppStore
    @Environment(\.dismiss) private var dismiss
    let day: String

    @State private var photoItems: [PhotosPickerItem] = []
    @State private var videoItem: PhotosPickerItem? = nil
    @State private var images: [UIImage] = []
    @State private var videoURL: URL? = nil
    @State private var note = ""
    @State private var style = "home"
    @State private var region = "any"
    @State private var status = ""
    @State private var busy = false
    @State private var task: Task<Void, Never>? = nil
    @State private var showCamera = false
    @State private var result: FoodEntry? = nil
    @State private var lastJpegs: [Data] = []
    @State private var question = ""

    var hasKey: Bool { !Keychain.get().isEmpty }

    var body: some View {
        NavigationStack {
            Form {
                if !hasKey {
                    Section {
                        Text("To scan food, add your Claude API key in Settings (get one at console.anthropic.com). It stays in this phone's Keychain. Quick add works without it.")
                            .font(.subheadline)
                    }
                }
                Section {
                    Text("Snap your plate or record a short slow pan around the thali. We pull frames from the video so every katori is seen once.")
                        .font(.caption).foregroundStyle(Color.muted)
                    Button { showCamera = true } label: { Label("Camera (photo or video)", systemImage: "camera") }
                        .disabled(!UIImagePickerController.isSourceTypeAvailable(.camera))
                    PhotosPicker(selection: $photoItems, maxSelectionCount: 8, matching: .images) {
                        Label("Photos from library", systemImage: "photo.on.rectangle")
                    }
                    PhotosPicker(selection: $videoItem, matching: .videos) {
                        Label("Video from library", systemImage: "video")
                    }
                    if let v = videoURL {
                        Text("Video ready: \(v.lastPathComponent). We will sample 6 frames.").font(.caption)
                    } else if !images.isEmpty {
                        ScrollView(.horizontal) {
                            HStack { ForEach(images.indices, id: \.self) { i in
                                Image(uiImage: images[i]).resizable().scaledToFill().frame(width: 64, height: 64).clipShape(RoundedRectangle(cornerRadius: 8))
                            } }
                        }
                    } else {
                        Text("No file chosen yet.").font(.caption).foregroundStyle(Color.muted)
                    }
                }
                Section("Anything we cannot see? (optional)") {
                    TextField("e.g. 3 rotis with ghee, dal is homemade, chai had 2 tsp sugar", text: $note, axis: .vertical).lineLimit(2...5)
                    Picker("Cooked", selection: $style) {
                        Text("At home").tag("home")
                        Text("Restaurant / dhaba / street").tag("restaurant")
                    }
                    Picker("Usual cuisine", selection: $region) {
                        ForEach(FoodAI.regions, id: \.0) { Text($0.1).tag($0.0) }
                    }
                }
                Section {
                    if busy {
                        HStack { SwiftUI.ProgressView(); Text(status).font(.subheadline) }
                        Button("Stop", role: .destructive) { task?.cancel(); busy = false; status = "Scan cancelled." }
                    } else {
                        if !status.isEmpty { Text(status).font(.subheadline).foregroundStyle(Color.plate) }
                        Button { run(extra: nil) } label: { Label("Scan meal", systemImage: "sparkles").frame(maxWidth: .infinity) }
                            .buttonStyle(PrimaryButtonStyle())
                            .disabled(!hasKey || (images.isEmpty && videoURL == nil))
                    }
                }
            }
            .screenBackground()
            .navigationTitle("AI food scan")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .cancellationAction) { Button("Close") { task?.cancel(); dismiss() } } }
            .onAppear { style = store.settings.style; region = store.settings.region }
            .onChange(of: photoItems) { items in
                Task {
                    var out: [UIImage] = []
                    for it in items { if let d = try? await it.loadTransferable(type: Data.self), let img = UIImage(data: d) { out.append(img) } }
                    images = out; videoURL = nil; status = ""
                }
            }
            .onChange(of: videoItem) { item in
                guard let item else { return }
                Task {
                    status = "Loading video..."
                    if let m = try? await item.loadTransferable(type: Movie.self) { videoURL = m.url; images = []; status = "" }
                    else { status = "This video could not be loaded." }
                }
            }
            .fullScreenCover(isPresented: $showCamera) {
                CameraPicker { img, url in
                    if let img { images = [img]; videoURL = nil }
                    if let url { videoURL = url; images = [] }
                }
                .ignoresSafeArea()
            }
            .sheet(item: $result) { r in
                FoodEditorView(entry: r, followUp: question.isEmpty ? nil : question,
                               onReestimate: { answer in result = nil; run(extra: answer) },
                               onSaved: { dismiss() })
            }
        }
    }

    func run(extra: String?) {
        let key = Keychain.get()
        guard !key.isEmpty else { status = "Add your API key in Settings first."; return }
        store.state.settings.style = style
        store.state.settings.region = region
        busy = true
        let fullNote = note + (extra.map { "\n" + $0 } ?? "")
        task = Task {
            do {
                var jpegs = lastJpegs
                if extra == nil || jpegs.isEmpty {
                    if let v = videoURL {
                        status = "Sampling frames from your video..."
                        jpegs = try await FoodAI.sampleFrames(url: v, count: 6)
                    } else {
                        status = "Preparing photos..."
                        jpegs = images.compactMap { FoodAI.jpeg($0) }
                    }
                    lastJpegs = jpegs
                }
                try Task.checkCancellation()
                status = "Claude is checking portions, rotis and ghee levels. This can take up to a minute..."
                let prompt = FoodAI.buildPrompt(frameCount: jpegs.count, fromVideo: videoURL != nil, note: fullNote, style: style, region: region)
                let text = try await FoodAI.analyze(apiKey: key, prompt: prompt, jpegs: jpegs)
                let r = try FoodAI.normalize(text)
                busy = false
                status = ""
                question = r.question
                result = FoodEntry(day: day, meal: Meal.forNow(), title: r.title, items: r.items, notes: r.notes, assumptions: r.assumptions, source: "ai")
            } catch is CancellationError {
                busy = false; status = "Scan cancelled."
            } catch {
                busy = false; status = error.localizedDescription
            }
        }
    }
}

/// UIKit camera for a photo or a short video.
struct CameraPicker: UIViewControllerRepresentable {
    let onPick: (UIImage?, URL?) -> Void
    @Environment(\.dismiss) private var dismiss

    func makeUIViewController(context: Context) -> UIImagePickerController {
        let p = UIImagePickerController()
        p.sourceType = .camera
        p.mediaTypes = [UTType.image.identifier, UTType.movie.identifier]
        p.videoMaximumDuration = 20
        p.videoQuality = .typeMedium
        p.delegate = context.coordinator
        return p
    }
    func updateUIViewController(_ vc: UIImagePickerController, context: Context) {}
    func makeCoordinator() -> Coordinator { Coordinator(self) }

    final class Coordinator: NSObject, UIImagePickerControllerDelegate, UINavigationControllerDelegate {
        let parent: CameraPicker
        init(_ p: CameraPicker) { parent = p }
        func imagePickerController(_ picker: UIImagePickerController, didFinishPickingMediaWithInfo info: [UIImagePickerController.InfoKey: Any]) {
            parent.onPick(info[.originalImage] as? UIImage, info[.mediaURL] as? URL)
            parent.dismiss()
        }
        func imagePickerControllerDidCancel(_ picker: UIImagePickerController) { parent.dismiss() }
    }
}

// MARK: - Food editor (AI results, quick add, manual, edit)

struct FoodEditorView: View {
    @EnvironmentObject var store: AppStore
    @Environment(\.dismiss) private var dismiss
    @State var e: FoodEntry
    var followUp: String? = nil
    var onReestimate: ((String) -> Void)? = nil
    var onSaved: (() -> Void)? = nil
    @State private var q = ""
    @State private var answer = ""

    init(entry: FoodEntry, followUp: String? = nil, onReestimate: ((String) -> Void)? = nil, onSaved: (() -> Void)? = nil) {
        _e = State(initialValue: entry)
        self.followUp = followUp
        self.onReestimate = onReestimate
        self.onSaved = onSaved
    }

    var exists: Bool { store.state.foods.contains { $0.id == e.id } }

    var body: some View {
        let t = Logic.sum(e.items)
        NavigationStack {
            Form {
                if e.source == "ai" && !exists {
                    Section {
                        Text("AI estimates can be off. Fix any item, change the portion, or remove what you did not eat.").font(.caption).foregroundStyle(Color.muted)
                        if !e.notes.isEmpty { Text("**Hidden fats:** \(e.notes)").font(.subheadline) }
                        if !e.assumptions.isEmpty {
                            DisclosureGroup("What the AI assumed") {
                                ForEach(e.assumptions, id: \.self) { Text("• " + $0).font(.caption) }
                            }
                        }
                        if let fq = followUp, let onReestimate {
                            VStack(alignment: .leading) {
                                Text("**Make it more accurate:** \(fq)").font(.subheadline)
                                HStack {
                                    TextField("Your answer", text: $answer).textFieldStyle(.roundedBorder)
                                    Button("Re-estimate") { onReestimate(answer) }.buttonStyle(GhostButtonStyle()).disabled(answer.isEmpty)
                                }
                            }
                        }
                    }
                }
                Section {
                    Picker("Meal", selection: $e.meal) { ForEach(Meal.allCases) { Text($0.label).tag($0) } }
                    TextField("Title, e.g. Rajma chawal", text: $e.title)
                }
                ForEach($e.items) { $it in
                    Section {
                        HStack {
                            TextField("Item name", text: $it.name).font(.headline)
                            Button(role: .destructive) { e.items.removeAll { $0.id == it.id } } label: { Image(systemName: "trash") }.buttonStyle(.borderless)
                        }
                        if !it.portion.isEmpty || it.grams > 0 || it.confidence != nil {
                            HStack(spacing: 8) {
                                if !it.portion.isEmpty { Text(it.portion) }
                                if it.grams > 0 { Text("about \(Int(it.grams)) g") }
                                if let c = it.confidence, e.source == "ai" {
                                    Text("confidence")
                                    Gauge(value: c) {}.gaugeStyle(.accessoryLinearCapacity).tint(.steel).frame(width: 60)
                                }
                            }
                            .font(.caption).foregroundStyle(Color.muted)
                        }
                        if !it.note.isEmpty { Text(it.note).font(.caption2).foregroundStyle(Color.muted) }
                        HStack {
                            macro("kcal", $it.kcal)
                            macro("Protein", $it.protein)
                            macro("Carbs", $it.carbs)
                            macro("Fat", $it.fat)
                        }
                        Stepper("Portion \(Logic.fmt(it.mult, 2))x", value: $it.mult, in: 0.25...10, step: 0.25)
                    }
                }
                Section("Add from Indian food list") {
                    TextField("Search roti, dal, idli, biryani...", text: $q)
                    let ql = q.trimmingCharacters(in: .whitespaces).lowercased()
                    let foods = Library.foods.filter { ql.isEmpty || $0.name.lowercased().contains(ql) }.prefix(ql.isEmpty ? 12 : 30)
                    ForEach(Array(foods)) { f in
                        Button {
                            e.items.append(FoodItem(name: f.name, portion: f.serving, grams: f.grams, kcal: f.kcal, protein: f.protein, carbs: f.carbs, fat: f.fat, fiber: f.fiber))
                        } label: {
                            HStack {
                                VStack(alignment: .leading) {
                                    Text(f.name).foregroundStyle(Color.iron)
                                    Text("\(f.serving) · \(Int(f.kcal)) kcal · P \(Logic.fmt(f.protein))").font(.caption).foregroundStyle(Color.muted)
                                }
                                Spacer()
                                Image(systemName: "plus.circle.fill").foregroundStyle(Color.plate)
                            }
                        }
                    }
                    Button { e.items.append(FoodItem(name: "Custom item")) } label: { Label("Add custom item", systemImage: "plus") }
                }
                Section {
                    LabeledContent("Total", value: "\(Int(t.kcal)) kcal · P \(Int(t.protein)) · C \(Int(t.carbs)) · F \(Int(t.fat))")
                    if exists { Button("Delete meal", role: .destructive) { store.deleteFood(e.id); dismiss() } }
                }
            }
            .screenBackground()
            .navigationTitle(exists ? "Edit meal" : e.source == "ai" ? "Check the estimate" : "Add food")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Save") {
                        guard !e.items.isEmpty else { return }
                        store.saveFood(e)
                        dismiss()
                        onSaved?()
                    }
                    .disabled(e.items.isEmpty)
                }
            }
        }
    }

    func macro(_ label: String, _ v: Binding<Double>) -> some View {
        VStack(spacing: 2) {
            Text(label).font(.caption2).foregroundStyle(Color.muted)
            NumberField(placeholder: "0", value: Binding(get: { v.wrappedValue }, set: { v.wrappedValue = max(0, $0 ?? 0) }))
                .padding(6).background(RoundedRectangle(cornerRadius: 6).fill(Color.field))
        }
    }
}
