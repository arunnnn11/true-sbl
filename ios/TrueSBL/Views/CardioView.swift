import SwiftUI

struct CardioView: View {
    @EnvironmentObject var store: AppStore
    @State private var type = "run"
    @State private var form: CardioForm? = nil
    @State private var confirmDiscard = false

    struct CardioForm: Identifiable { let id = UUID(); var entry: CardioEntry; var fromLive: Bool }

    var body: some View {
        let s = store.state
        let ws = Logic.startOfWeek(Date())
        let week = s.cardio.filter { $0.startedAt >= ws }
        ScrollView {
            VStack(alignment: .leading, spacing: 14) {
                Text("Cardiomaxxing: runs, rides, swims and more. Relax, it will not kill your bench.").foregroundStyle(Color.muted)
                if let ca = s.cardioActive {
                    Card {
                        HStack {
                            Label(Logic.cardioType(ca.type).name, systemImage: Logic.cardioType(ca.type).symbol).font(.title3.weight(.bold))
                            Spacer()
                            Badge(text: ca.clock.isPaused ? "Paused" : "Live", color: ca.clock.isPaused ? .plate : .ok)
                        }
                        TimelineView(.periodic(from: .now, by: 1)) { ctx in
                            Text(Logic.clockText(ca.clock.elapsed(ctx.date)))
                                .font(.system(size: 56, weight: .bold)).fontDesign(.serif).monospacedDigit()
                        }
                        HStack {
                            Button { store.toggleCardioPause() } label: {
                                Label(ca.clock.isPaused ? "Resume" : "Pause", systemImage: ca.clock.isPaused ? "play.fill" : "pause.fill").frame(maxWidth: .infinity)
                            }
                            .buttonStyle(GhostButtonStyle())
                            Button {
                                if let d = store.cardioDraftFromLive() { form = CardioForm(entry: d, fromLive: true) }
                            } label: { Label("Finish and log", systemImage: "flag.checkered").frame(maxWidth: .infinity) }
                                .buttonStyle(PrimaryButtonStyle())
                            Button(role: .destructive) { confirmDiscard = true } label: { Image(systemName: "trash") }.buttonStyle(GhostButtonStyle())
                        }
                    }
                } else {
                    Card {
                        Text("Live session").font(.title3.weight(.bold)).fontDesign(.serif)
                        HStack {
                            Picker("Type", selection: $type) {
                                ForEach(Logic.cardioTypes) { t in Label(t.name, systemImage: t.symbol).tag(t.id) }
                            }
                            Spacer()
                            Button { store.startCardio(type) } label: { Label("Start", systemImage: "play.fill") }.buttonStyle(PrimaryButtonStyle())
                        }
                        Text("A stopwatch you can pause. When you finish, add distance and we estimate calories.").font(.caption).foregroundStyle(Color.muted)
                    }
                }
                Button { form = CardioForm(entry: CardioEntry(), fromLive: false) } label: {
                    Label("Log a past session", systemImage: "plus").frame(maxWidth: .infinity).padding(.vertical, 10)
                }
                .buttonStyle(GhostButtonStyle())
                SectionTitle(text: "This week")
                HStack(spacing: 10) {
                    StatTile(value: "\(week.count)", label: "sessions")
                    StatTile(value: Logic.fmt(Logic.toDisplayDistance(week.reduce(0) { $0 + $1.km }, s.settings.dist), 1), label: s.settings.dist.rawValue)
                    StatTile(value: "\(Int(week.reduce(0) { $0 + $1.kcal }))", label: "kcal burned")
                }
                SectionTitle(text: "History")
                let list = s.cardio.sorted { $0.startedAt > $1.startedAt }
                if list.isEmpty {
                    Card { Text("No cardio yet. Even a 20 minute walk counts. Start ascending.").foregroundStyle(Color.muted) }
                }
                ForEach(list.prefix(60)) { c in
                    Button { form = CardioForm(entry: c, fromLive: false) } label: { cardioRow(c) }.buttonStyle(.plain)
                }
            }
            .padding()
        }
        .screenBackground()
        .navigationTitle("Cardio")
        .sheet(item: $form) { f in CardioFormView(entry: f.entry, fromLive: f.fromLive) }
        .alert("Discard this cardio session?", isPresented: $confirmDiscard) {
            Button("Discard", role: .destructive) { store.state.cardioActive = nil }
            Button("Cancel", role: .cancel) {}
        }
    }

    func cardioRow(_ c: CardioEntry) -> some View {
        let t = Logic.cardioType(c.type)
        let du = store.settings.dist
        let dist = Logic.toDisplayDistance(c.km, du)
        var bits = [Logic.durationWords(c.durationSec)]
        if dist > 0 { bits.append("\(Logic.fmt(dist, 2)) \(du.rawValue)") }
        if dist > 0 && c.type != "swim" { bits.append("\(Logic.paceText(sec: c.durationSec, dist: dist)) /\(du.rawValue)") }
        bits.append("\(Int(c.kcal)) kcal")
        if let hr = c.hr { bits.append("\(hr) bpm") }
        return Card(padding: 12) {
            HStack {
                Image(systemName: t.symbol).font(.title2).foregroundStyle(Color.steel).frame(width: 36)
                VStack(alignment: .leading, spacing: 2) {
                    Text(t.name).font(.headline)
                    Text(c.startedAt.formatted(date: .abbreviated, time: .shortened)).font(.caption).foregroundStyle(Color.muted)
                    Text(bits.joined(separator: " · ")).font(.subheadline)
                    if !c.notes.isEmpty { Text(c.notes).font(.caption).foregroundStyle(Color.muted) }
                }
                Spacer()
                Image(systemName: "chevron.right").foregroundStyle(Color.muted)
            }
        }
    }
}

struct CardioFormView: View {
    @EnvironmentObject var store: AppStore
    @Environment(\.dismiss) private var dismiss
    @State var e: CardioEntry
    let fromLive: Bool
    @State private var durText: String
    @State private var dist: Double?
    @State private var kcal: Double?
    @State private var hr: Double?

    init(entry: CardioEntry, fromLive: Bool) {
        _e = State(initialValue: entry)
        self.fromLive = fromLive
        _durText = State(initialValue: Logic.hms(entry.durationSec))
        _dist = State(initialValue: nil)
        _kcal = State(initialValue: entry.kcal > 0 ? entry.kcal : nil)
        _hr = State(initialValue: entry.hr.map(Double.init))
    }

    var exists: Bool { store.state.cardio.contains { $0.id == e.id } }

    var body: some View {
        let du = store.settings.dist
        let sec = Logic.parseDuration(durText)
        let km = Logic.fromDisplayDistance(dist ?? 0, du)
        let auto = sec.map { Logic.cardioCalories(e.type, sec: $0, km: km, bodyKg: store.settings.bodyKg) } ?? 0
        let t = Logic.cardioType(e.type)
        NavigationStack {
            Form {
                Picker("Type", selection: $e.type) { ForEach(Logic.cardioTypes) { Text($0.name).tag($0.id) } }
                DatePicker("Start", selection: $e.startedAt)
                LabeledContent("Duration (h:mm:ss)") {
                    TextField("0:30:00", text: $durText).multilineTextAlignment(.trailing).keyboardType(.numbersAndPunctuation)
                }
                if t.distance || km > 0 {
                    LabeledContent("Distance (\(du.rawValue))") { NumberField(placeholder: "0", value: $dist).multilineTextAlignment(.trailing) }
                }
                LabeledContent("Avg heart rate") { NumberField(placeholder: "optional", value: $hr, decimals: false) }
                Toggle("Auto-estimate calories", isOn: $e.kcalAuto)
                LabeledContent("Calories") {
                    if e.kcalAuto { Text("\(Int(auto)) kcal").foregroundStyle(Color.muted) }
                    else { NumberField(placeholder: "0", value: $kcal, decimals: false) }
                }
                if let sec, sec > 0, (dist ?? 0) > 0 {
                    Text("Pace \(Logic.paceText(sec: sec, dist: dist!)) per \(du.rawValue), speed \(Logic.fmt(dist! / (Double(sec) / 3600), 1)) \(du.rawValue)/h")
                        .font(.caption).foregroundStyle(Color.muted)
                } else if sec == nil {
                    Text("Duration format: h:mm:ss, mm:ss, or minutes.").font(.caption).foregroundStyle(Color.plate)
                }
                TextField("Notes", text: $e.notes)
                Text("Calories use your body weight (\(store.w(store.settings.bodyKg))) and the activity's MET value, adjusted for speed on runs, walks and rides.")
                    .font(.caption).foregroundStyle(Color.muted)
                if exists {
                    Button("Delete", role: .destructive) { store.state.cardio.removeAll { $0.id == e.id }; dismiss() }
                }
            }
            .screenBackground()
            .navigationTitle(exists ? "Edit cardio" : "Log cardio")
            .onAppear { if e.km > 0 { dist = Logic.toDisplayDistance(e.km, du) } }
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Save") {
                        guard let sec, sec > 0 else { return }
                        var out = e
                        out.durationSec = sec
                        out.km = km > 0 ? km : 0
                        out.hr = hr.map { Int($0) }
                        out.kcal = e.kcalAuto ? auto : (kcal ?? 0)
                        store.saveCardio(out, fromLive: fromLive)
                        dismiss()
                    }
                    .disabled((sec ?? 0) <= 0)
                }
            }
        }
    }
}
