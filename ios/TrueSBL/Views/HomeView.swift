import SwiftUI

struct HomeView: View {
    @EnvironmentObject var store: AppStore
    @Binding var tab: Tab
    @State private var showScan = false
    @State private var showSettings = false

    var greeting: String {
        let d = Date(), h = Calendar.current.component(.hour, from: d)
        if Calendar.current.component(.weekday, from: d) == 2 && h >= 5 { return "Monday. International Chest Day. Bench." }
        if h < 5 { return "Late-night bench thoughts. Respect." }
        if h < 12 { return "Morning. Bench before breakfast?" }
        if h < 17 { return "Afternoon. It is bench o'clock." }
        if h < 21 { return "Evening. Every day is chest day." }
        return "Night. Sleep builds bench."
    }

    var body: some View {
        let s = store.state
        let tot = Logic.dayTotals(s.foods, Logic.dateKey(Date()))
        let ws = Logic.startOfWeek(Date())
        let wk = s.workouts.filter { $0.startedAt >= ws }
        let cd = s.cardio.filter { $0.startedAt >= ws }
        let streak = Logic.streakDays(s.workouts.map(\.startedAt) + s.cardio.map(\.startedAt))

        ScrollView {
            VStack(alignment: .leading, spacing: 14) {
                if let a = s.active {
                    Button { tab = .lift } label: {
                        HStack {
                            Image(systemName: a.clock.isPaused ? "pause.fill" : "dumbbell.fill")
                            Text(a.name + (a.clock.isPaused ? " (paused)" : " in progress")).lineLimit(1)
                            Spacer()
                            TimelineView(.periodic(from: .now, by: 1)) { _ in Text(Logic.clockText(a.clock.elapsed())).monospacedDigit() }
                        }
                        .font(.headline).foregroundStyle(Color.accentInk).padding(14)
                        .background(RoundedRectangle(cornerRadius: 14).fill(Color.plate))
                    }
                }
                Card {
                    HStack(alignment: .top, spacing: 12) {
                        VStack(alignment: .leading, spacing: 8) {
                            Text(greeting).font(.largeTitle.weight(.bold)).fontDesign(.serif)
                            BenchLede()
                            HStack {
                                Badge(text: store.benchRank.name)
                                Badge(text: "\(streak) day streak", color: .steel)
                            }
                        }
                        Spacer(minLength: 0)
                        FuelRing(value: tot.kcal, target: s.settings.targets.kcal)
                    }
                }
                Card {
                    Text("Today's fuel").font(.title3.weight(.bold)).fontDesign(.serif)
                    MacroBars(totals: tot, targets: s.settings.targets)
                    Text(fuelLine(tot, s.settings.targets)).font(.footnote).foregroundStyle(Color.muted)
                }
                HealthTodayCard()
                SectionTitle(text: "Quick start")
                VStack(spacing: 10) {
                    if s.active != nil {
                        bigButton("Resume workout", "play.fill", primary: true) { tab = .lift }
                    } else {
                        if let r = store.nextRoutine() {
                            bigButton("Start \(r.name)", "play.fill", primary: true) { store.startWorkout(r); tab = .lift }
                        }
                        bigButton("Empty workout", "dumbbell") { store.startWorkout(nil); tab = .lift }
                    }
                    bigButton("Scan food with AI", "camera") { showScan = true }
                    bigButton("Log cardio", "figure.run") { tab = .cardio }
                }
                SectionTitle(text: "This week")
                HStack(spacing: 10) {
                    StatTile(value: "\(wk.count)", label: "lift sessions")
                    StatTile(value: store.vol(wk.reduce(0) { $0 + Logic.volume($1) }), label: "volume moved")
                    StatTile(value: "\(cd.reduce(0) { $0 + $1.durationSec } / 60)", label: "cardio min")
                }
                if let last = s.workouts.max(by: { $0.startedAt < $1.startedAt }) {
                    SectionTitle(text: "Last session")
                    WorkoutRow(workout: last)
                } else {
                    Card {
                        Text("It's never over.").font(.headline)
                        Text("Start SBL Bench Day, log your bench and get ranked.").foregroundStyle(Color.muted)
                    }
                }
            }
            .padding()
        }
        .screenBackground()
        .navigationTitle("True SBL")
        .toolbar {
            ToolbarItem(placement: .topBarLeading) { BrandMark(size: 28) }
            ToolbarItem(placement: .topBarTrailing) {
                Button { showSettings = true } label: { Image(systemName: "gearshape") }
            }
        }
        .sheet(isPresented: $showScan) { ScanView(day: Logic.dateKey(Date())) }
        .sheet(isPresented: $showSettings) { SettingsView() }
    }

    func bigButton(_ title: String, _ icon: String, primary: Bool = false, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            Label(title, systemImage: icon).font(.headline).frame(maxWidth: .infinity).padding(.vertical, 14)
        }
        .foregroundStyle(primary ? Color.accentInk : Color.iron)
        .background(RoundedRectangle(cornerRadius: 14).fill(primary ? Color.plate : Color.card))
        .overlay(RoundedRectangle(cornerRadius: 14).stroke(primary ? Color.clear : Color.line))
    }
}

func fuelLine(_ tot: Logic.Totals, _ tg: Targets) -> String {
    if tot.kcal == 0 { return "Nothing logged yet. Scan your first plate." }
    if tot.protein < tg.protein * 0.8 {
        return "Protein maxxing needed: \(Int((tg.protein - tot.protein).rounded())) g to go. Your bench is built in the kitchen: paneer, dal, eggs, chicken, whey."
    }
    if tot.kcal > tg.kcal * 1.08 { return "Over target today. Call it a bench bulk. Tomorrow we are so back." }
    return "Macros locked in. Your bench says thank you."
}

/// One-line bench rank summary used on Home, Progress and the summary sheet.
struct BenchLede: View {
    @EnvironmentObject var store: AppStore
    var body: some View {
        let b = store.benchBest
        let r = store.benchRank
        let u = store.unit.rawValue
        Group {
            if b.e1rm == 0 {
                Text("Rank: **Sub5**. No bench logged yet. Log a Barbell Bench Press set (12 reps or fewer) to get ranked. First question in any gym: what do you bench?")
            } else {
                Text("Rank: **\(r.name)**. \(r.line) Bench \(store.w(b.e1rm)) e1RM (\(Logic.fmt(b.e1rm / max(1, store.settings.bodyKg), 2))x body weight).")
                + Text(r.next.map { " \(Logic.fmt(r.toNext, 1)) \(u) more to \($0) at \(Logic.fmt(r.nextAt, 0)) \(u)." } ?? "")
            }
        }
        .font(.subheadline)
    }
}

struct WorkoutRow: View {
    @EnvironmentObject var store: AppStore
    let workout: Workout
    var body: some View {
        NavigationLink { WorkoutDetailView(workout: workout) } label: {
            Card {
                HStack(alignment: .top) {
                    VStack(alignment: .leading, spacing: 2) {
                        Text(workout.name).font(.headline).foregroundStyle(Color.iron)
                        Text(workout.startedAt.formatted(date: .abbreviated, time: .shortened)).font(.caption).foregroundStyle(Color.muted)
                    }
                    Spacer()
                    if workout.prs > 0 { Badge(text: "\(workout.prs) PR\(workout.prs == 1 ? "" : "s")") }
                }
                HStack(spacing: 14) {
                    Text("**\(Logic.durationWords(workout.durationSec))** time")
                    Text("**\(store.vol(Logic.volume(workout)))**")
                    Text("**\(Logic.setCount(workout))** sets")
                }
                .font(.subheadline).foregroundStyle(Color.iron)
                Text(workout.exercises.map { store.exercise($0.exId).name }.joined(separator: ", "))
                    .font(.caption).foregroundStyle(Color.muted).lineLimit(2).multilineTextAlignment(.leading)
            }
        }
        .buttonStyle(.plain)
    }
}
