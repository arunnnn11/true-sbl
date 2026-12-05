import SwiftUI

struct Card<Content: View>: View {
    var padding: CGFloat = 16
    @ViewBuilder var content: Content
    var body: some View {
        VStack(alignment: .leading, spacing: 10) { content }
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(padding)
            .background(RoundedRectangle(cornerRadius: 16).fill(Color.card))
            .overlay(RoundedRectangle(cornerRadius: 16).stroke(Color.line, lineWidth: 1))
    }
}

struct Badge: View {
    let text: String
    var color: Color = .plate
    var body: some View {
        Text(text)
            .font(.caption.weight(.bold)).fontWidth(.condensed)
            .padding(.horizontal, 8).padding(.vertical, 3)
            .foregroundStyle(.white)
            .background(Capsule().fill(color))
    }
}

struct SectionTitle: View {
    let text: String
    var trailing: String? = nil
    var body: some View {
        HStack {
            Text(text).font(.title2.weight(.bold)).fontWidth(.condensed)
            Spacer()
            if let t = trailing { Text(t).font(.subheadline).foregroundStyle(Color.muted) }
        }
        .padding(.top, 8)
    }
}

struct StatTile: View {
    let value: String
    let label: String
    var body: some View {
        VStack(spacing: 2) {
            Text(value).font(.title2.weight(.bold)).fontWidth(.condensed).monospacedDigit().lineLimit(1).minimumScaleFactor(0.6)
            Text(label).font(.caption).foregroundStyle(Color.muted)
        }
        .frame(maxWidth: .infinity)
        .padding(.vertical, 12)
        .background(RoundedRectangle(cornerRadius: 12).fill(Color.field))
    }
}

struct MacroBars: View {
    let totals: Logic.Totals
    let targets: Targets
    var body: some View {
        VStack(spacing: 8) {
            row("Calories", totals.kcal, targets.kcal, "")
            row("Protein", totals.protein, targets.protein, "g")
            row("Carbs", totals.carbs, targets.carbs, "g")
            row("Fat", totals.fat, targets.fat, "g")
        }
    }
    func row(_ label: String, _ v: Double, _ t: Double, _ u: String) -> some View {
        let pct = t > 0 ? min(1, v / t) : 0
        return HStack(spacing: 10) {
            Text(label).font(.subheadline).frame(width: 64, alignment: .leading)
            GeometryReader { g in
                ZStack(alignment: .leading) {
                    Capsule().fill(Color.field)
                    Capsule().fill(v > t && t > 0 ? Color.plate : Color.steel).frame(width: g.size.width * pct)
                }
            }
            .frame(height: 10)
            Text("\(Int(v.rounded())) / \(Int(t.rounded()))\(u)").font(.caption.monospacedDigit()).frame(width: 92, alignment: .trailing)
        }
    }
}

/// Bumper-plate ring that fills with today's fuel.
struct FuelRing: View {
    let value: Double
    let target: Double
    var body: some View {
        let pct = target > 0 ? min(1, value / target) : 0
        let left = target - value
        ZStack {
            Circle().stroke(Color.field, lineWidth: 14)
            Circle().trim(from: 0, to: pct)
                .stroke(value > target ? Color.plate : Color.steel, style: StrokeStyle(lineWidth: 14, lineCap: .round))
                .rotationEffect(.degrees(-90))
            VStack(spacing: 0) {
                Text("\(Int(abs(left).rounded()))").font(.title2.weight(.bold)).fontWidth(.condensed).monospacedDigit()
                Text(left >= 0 ? "kcal left" : "kcal over").font(.caption2).foregroundStyle(Color.muted)
            }
        }
        .frame(width: 110, height: 110)
    }
}

struct ExerciseAvatar: View {
    let name: String
    var size: CGFloat = 40
    var body: some View {
        ZStack {
            Circle().fill(Color.plate)
            Circle().fill(Color.iron).frame(width: size * 0.56, height: size * 0.56)
            Text(String(name.prefix(1))).font(.system(size: size * 0.32, weight: .bold)).fontWidth(.condensed).foregroundStyle(Color.chalk)
        }
        .frame(width: size, height: size)
    }
}

extension View {
    func screenBackground() -> some View {
        self.scrollContentBackground(.hidden).background(Color.chalk.ignoresSafeArea())
    }
}

/// Decimal text field bound to an optional Double.
struct NumberField: View {
    let placeholder: String
    @Binding var value: Double?
    var decimals = true
    @State private var text = ""
    @FocusState private var focused: Bool

    var body: some View {
        TextField(placeholder, text: $text)
            .keyboardType(decimals ? .decimalPad : .numberPad)
            .multilineTextAlignment(.center)
            .focused($focused)
            .onAppear { text = format(value) }
            .onChange(of: value) { v in if !focused { text = format(v) } }
            .onChange(of: text) { t in
                let cleaned = t.replacingOccurrences(of: ",", with: ".")
                value = cleaned.isEmpty ? nil : Double(cleaned)
            }
    }
    private func format(_ v: Double?) -> String { v.map { Logic.fmt($0, 2) } ?? "" }
}

func dayLabel(_ key: String) -> String {
    let today = Logic.dateKey(Date())
    let yesterday = Logic.dateKey(Date().addingTimeInterval(-86400))
    if key == today { return "Today" }
    if key == yesterday { return "Yesterday" }
    guard let d = Logic.parseDateKey(key) else { return key }
    return d.formatted(.dateTime.weekday(.abbreviated).day().month(.abbreviated))
}
