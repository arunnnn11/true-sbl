import Charts
import SwiftUI

struct ProgressTabView: View {
    @EnvironmentObject var store: AppStore
    enum Sub: String, CaseIterable { case history = "History", ranks = "Ranks", exercises = "Exercises", body = "Body weight" }
    @State private var sub: Sub = .history

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 14) {
                Text("Receipts of the ascension. Next time someone asks what you bench, show them this.").foregroundStyle(Color.muted)
                Picker("View", selection: $sub) { ForEach(Sub.allCases, id: \.self) { Text($0.rawValue).tag($0) } }.pickerStyle(.segmented)
                switch sub {
                case .history: HistorySection()
                case .ranks: RanksSection()
                case .exercises: ExerciseProgressSection()
                case .body: BodyWeightSection()
                }
            }
            .padding()
        }
        .screenBackground()
        .navigationTitle("Progress")
    }
}

struct BenchLadder: View {
    @EnvironmentObject var store: AppStore
    var body: some View {
        let r = store.benchRank
        VStack(alignment: .leading, spacing: 8) {
            ForEach(Array(Logic.benchTiers.enumerated()), id: \.offset) { i, t in
                let at = r.unit == .lb ? t.lb : t.kg
                HStack(alignment: .top, spacing: 10) {
                    Text(i == 0 ? "start" : "\(Int(at)) \(r.unit.rawValue)")
                        .font(.caption.weight(.bold)).foregroundStyle(i <= r.index ? Color.accentInk : Color.iron)
                        .frame(width: 64).padding(.vertical, 3)
                        .background(Capsule().fill(i <= r.index ? Color.plate : Color.field))
                    VStack(alignment: .leading, spacing: 1) {
                        Text(t.name + (i == r.index ? " (you)" : "")).font(.subheadline.weight(.bold))
                        Text(t.line).font(.caption).foregroundStyle(Color.muted)
                    }
                    Spacer()
                    if i <= r.index { Image(systemName: "checkmark").foregroundStyle(Color.ok) }
                }
            }
        }
    }
}

struct HistorySection: View {
    @EnvironmentObject var store: AppStore
    var body: some View {
        let s = store.state
        let b = store.benchBest
        let weeks = Logic.weeklyVolume(s.workouts, weeks: 8)
        VStack(alignment: .leading, spacing: 14) {
            Card {
                Text("Bench press rank").font(.title3.weight(.bold)).fontDesign(.serif)
                BenchLede()
                if let d = b.date {
                    Text("Best set: \(store.w(b.weight)) x \(b.reps) on \(d.formatted(date: .abbreviated, time: .omitted)). Ranks use estimated 1RM from Barbell or Paused Bench Press sets of 12 reps or fewer.")
                        .font(.caption).foregroundStyle(Color.muted)
                }
                DisclosureGroup("The bench ladder") { BenchLadder().padding(.top, 6) }.tint(.iron)
                DisclosureGroup("Heavy bench references") {
                    VStack(alignment: .leading, spacing: 6) {
                        ForEach(Logic.heavyBenchRefs, id: \.0) { ref in
                            VStack(alignment: .leading, spacing: 1) {
                                Text(ref.0).font(.subheadline.weight(.bold))
                                Text(ref.1).font(.caption).foregroundStyle(Color.muted)
                            }
                        }
                        if b.e1rm > 0 {
                            Text("You: \(store.w(b.e1rm)), \(Logic.fmt(b.e1rm / max(1, s.settings.bodyKg), 2))x body weight.").font(.caption.weight(.semibold)).foregroundStyle(Color.plate)
                        }
                    }
                    .padding(.top, 6)
                }
                .tint(.iron)
            }
            Card {
                Text("Weekly volume").font(.title3.weight(.bold)).fontDesign(.serif)
                Chart(weeks, id: \.0) { w in
                    BarMark(x: .value("Week", w.0, unit: .weekOfYear), y: .value("Volume", Logic.toDisplayWeight(w.1, store.unit)))
                        .foregroundStyle(Color.steel)
                }
                .frame(height: 160)
                Text("Weeks start on Monday. Volume is weight x reps of work sets, in \(store.unit.rawValue).").font(.caption2).foregroundStyle(Color.muted)
            }
            SectionTitle(text: "Sessions", trailing: "\(s.workouts.count) total")
            if s.workouts.isEmpty {
                Card { Text("No sessions yet. Your history shows up here after your first workout.").foregroundStyle(Color.muted) }
            }
            ForEach(s.workouts.sorted { $0.startedAt > $1.startedAt }) { w in WorkoutRow(workout: w) }
        }
    }
}

/// A rank for every lift you have logged.
struct RanksSection: View {
    @EnvironmentObject var store: AppStore
    var body: some View {
        let s = store.state
        let ids = Array(NSOrderedSet(array: s.workouts.sorted { $0.startedAt > $1.startedAt }
            .flatMap { $0.exercises.filter { !Logic.workSets($0).isEmpty }.map(\.exId) })).compactMap { $0 as? String }
        let ranked = ids.map { id -> (String, Logic.RankInfo, Double) in
            let ex = store.exercise(id)
            let best = Logic.exerciseBest(s.workouts, ex, bodyKg: s.settings.bodyKg).value
            return (id, Logic.exerciseRank(ex, bestValue: best, unit: store.unit), best)
        }.sorted { $0.1.index > $1.1.index }
        VStack(alignment: .leading, spacing: 10) {
            ZStack(alignment: .bottomLeading) {
                Image("RankMountain").resizable().scaledToFill().frame(height: 220).clipped()
                LinearGradient(colors: [.clear, Color.chalk], startPoint: .center, endPoint: .bottom)
                VStack(alignment: .leading, spacing: 2) {
                    Text("The climb").font(.title2.weight(.semibold)).fontDesign(.serif)
                    Text("Sub5 at the trailhead, True Adam at the castle. You are \(store.benchRank.name) on bench.").font(.caption).foregroundStyle(Color.muted)
                }
                .padding(14)
            }
            .clipShape(RoundedRectangle(cornerRadius: 18))
            .overlay(RoundedRectangle(cornerRadius: 18).stroke(Color.line, lineWidth: 0.75))
            Text("Every lift gets the same eight tiers. Its ladder is the bench ladder scaled to how heavy that lift usually is. Weighted dips and pull-ups count body weight plus load; bodyweight moves rank on reps.")
                .font(.caption).foregroundStyle(Color.muted)
            if ranked.isEmpty {
                Card { Text("No ranked lifts yet. Finish a workout to get tiered.").foregroundStyle(Color.muted) }
            }
            ForEach(ranked, id: \.0) { item in
                let (id, r, e) = item
                Card(padding: 12) {
                    HStack(alignment: .top) {
                        ExerciseAvatar(name: store.exercise(id).name, size: 34)
                        VStack(alignment: .leading, spacing: 2) {
                            Text(store.exercise(id).name).font(.headline)
                            Text((r.unitLabel == "reps" ? "Best \(Int(e)) reps" : "Best e1RM \(store.w(e))") + " · \(r.line)" + (r.next.map { " · \(Logic.fmt(r.toNext, 1)) \(r.unitLabel) to \($0)" } ?? ""))
                                .font(.caption).foregroundStyle(Color.muted)
                        }
                        Spacer()
                        Badge(text: r.name, color: r.index >= 4 ? .plate : .steel)
                    }
                    SwiftUI.ProgressView(value: Double(r.index), total: Double(Logic.benchTiers.count - 1)).tint(.plate)
                }
            }
        }
    }
}

struct ExerciseProgressSection: View {
    @EnvironmentObject var store: AppStore
    @State private var exId: String = ""
    var body: some View {
        let s = store.state
        let ids = Array(NSOrderedSet(array: s.workouts.flatMap { $0.exercises.filter { !Logic.workSets($0).isEmpty }.map(\.exId) })).compactMap { $0 as? String }
        if ids.isEmpty {
            Card { Text("No lifts logged. Finish a workout to see your strength curve.").foregroundStyle(Color.muted) }
        } else {
            let sel = ids.contains(exId) ? exId : ids[0]
            let best = Logic.best(s.workouts, sel)
            let series = Logic.series(s.workouts, sel)
            VStack(alignment: .leading, spacing: 14) {
                Card {
                    Picker("Exercise", selection: Binding(get: { sel }, set: { exId = $0 })) {
                        ForEach(ids, id: \.self) { Text(store.exercise($0).name).tag($0) }
                    }
                    HStack(spacing: 10) {
                        StatTile(value: Logic.fmt(Logic.toDisplayWeight(best.e1rm, store.unit), 1), label: "best e1RM (\(store.unit.rawValue))")
                        StatTile(value: Logic.fmt(Logic.toDisplayWeight(best.weight, store.unit), 1), label: "heaviest (\(store.unit.rawValue))")
                        StatTile(value: "\(best.reps)", label: "most reps")
                    }
                    let ex = store.exercise(sel)
                    let r = Logic.exerciseRank(ex, bestValue: Logic.exerciseBest(s.workouts, ex, bodyKg: s.settings.bodyKg).value, unit: store.unit)
                    HStack {
                        Text("Tier").font(.subheadline)
                        Badge(text: r.name)
                        Text(r.next.map { "\(Logic.fmt(r.toNext, 1)) \(r.unitLabel) to \($0)" } ?? r.line).font(.caption).foregroundStyle(Color.muted)
                        Spacer()
                    }
                    Chart(series, id: \.0) { p in
                        LineMark(x: .value("Date", p.0), y: .value("e1RM", Logic.toDisplayWeight(p.1, store.unit))).foregroundStyle(Color.plate)
                        PointMark(x: .value("Date", p.0), y: .value("e1RM", Logic.toDisplayWeight(p.1, store.unit))).foregroundStyle(Color.plate)
                    }
                    .frame(height: 180)
                    Text("Estimated 1RM per session (Epley formula) from work sets.").font(.caption2).foregroundStyle(Color.muted)
                }
                SectionTitle(text: "Personal records")
                ForEach(ids, id: \.self) { id in
                    let b = Logic.best(s.workouts, id)
                    Card(padding: 12) {
                        HStack {
                            VStack(alignment: .leading) {
                                Text(store.exercise(id).name).font(.headline)
                                Text("e1RM \(store.w(b.e1rm)) · heaviest \(store.w(b.weight)) · \(b.reps) reps").font(.caption).foregroundStyle(Color.muted)
                            }
                            Spacer()
                        }
                    }
                }
            }
        }
    }
}

struct BodyWeightSection: View {
    @EnvironmentObject var store: AppStore
    @State private var value: Double? = nil
    var body: some View {
        let s = store.state
        let sorted = s.weights.sorted { $0.t < $1.t }
        VStack(alignment: .leading, spacing: 14) {
            Card {
                Text("Log body weight").font(.title3.weight(.bold)).fontDesign(.serif)
                HStack {
                    NumberField(placeholder: Logic.fmt(Logic.toDisplayWeight(s.settings.bodyKg, store.unit), 1), value: $value)
                        .padding(10).background(RoundedRectangle(cornerRadius: 10).fill(Color.field))
                    Text(store.unit.rawValue)
                    Button("Save") {
                        guard let v = value, v > 0 else { return }
                        let kg = Logic.fromDisplayWeight(v, store.unit)
                        store.state.weights.append(BodyWeight(t: Date(), kg: kg))
                        store.state.settings.bodyKg = kg
                        value = nil
                        store.say("Weight logged.")
                    }
                    .buttonStyle(PrimaryButtonStyle())
                }
                if sorted.count > 1 {
                    Chart(sorted) { w in
                        LineMark(x: .value("Date", w.t), y: .value("Weight", Logic.toDisplayWeight(w.kg, store.unit))).foregroundStyle(Color.steel)
                    }
                    .chartYScale(domain: .automatic(includesZero: false))
                    .frame(height: 160)
                }
            }
            ForEach(sorted.reversed()) { w in
                HStack {
                    Text(w.t.formatted(date: .abbreviated, time: .shortened)).foregroundStyle(Color.muted)
                    Spacer()
                    Text(store.w(w.kg)).font(.headline)
                    Button(role: .destructive) { store.state.weights.removeAll { $0.id == w.id } } label: { Image(systemName: "trash") }.buttonStyle(.borderless)
                }
                .padding(.horizontal, 4)
            }
        }
    }
}
