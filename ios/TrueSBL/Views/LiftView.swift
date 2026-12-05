import SwiftUI

struct LiftView: View {
    @EnvironmentObject var store: AppStore
    @State private var editing: Routine? = nil
    @State private var showLibrary = false
    @State private var summary: AppStore.Summary? = nil

    var body: some View {
        Group {
            if store.state.active != nil {
                ActiveWorkoutView(summary: $summary)
            } else {
                routineList
            }
        }
        .sheet(item: $summary) { s in WorkoutSummaryView(summary: s) }
    }

    var routineList: some View {
        Group {
            ScrollView {
                VStack(alignment: .leading, spacing: 14) {
                    Text("Science-based lifting: low volume, stretch-focused, 4-8 reps at 0-2 reps in reserve. Your rank comes from your bench press, so log it.")
                        .foregroundStyle(Color.muted)
                    HStack(spacing: 10) {
                        Button { store.startWorkout(nil) } label: {
                            Label("Empty workout", systemImage: "plus").frame(maxWidth: .infinity).padding(.vertical, 12)
                        }
                        .buttonStyle(PrimaryButtonStyle())
                        Button { showLibrary = true } label: {
                            Label("Exercise library", systemImage: "list.bullet").frame(maxWidth: .infinity).padding(.vertical, 12)
                        }
                        .buttonStyle(GhostButtonStyle())
                    }
                    HStack {
                        SectionTitle(text: "Routines")
                        Button { editing = Routine(id: "", name: "", note: "", exercises: []) } label: { Label("New", systemImage: "plus") }
                            .buttonStyle(GhostButtonStyle()).padding(.top, 8)
                    }
                    if store.state.routines.isEmpty {
                        Card { Text("No routines. Create one, or restore the SBL presets in Settings.").foregroundStyle(Color.muted) }
                    }
                    ForEach(store.state.routines) { r in
                        Card {
                            HStack(alignment: .top) {
                                VStack(alignment: .leading, spacing: 2) {
                                    Text(r.name).font(.title3.weight(.bold)).fontDesign(.serif)
                                    Text("\(r.exercises.count) exercises, \(r.exercises.reduce(0) { $0 + $1.sets }) sets" + (r.builtin ? " · SBL preset" : ""))
                                        .font(.caption).foregroundStyle(Color.muted)
                                }
                                Spacer()
                                Button { editing = r } label: { Image(systemName: "pencil") }.buttonStyle(GhostButtonStyle())
                            }
                            Text(r.exercises.map { store.exercise($0.exId).name }.joined(separator: ", ")).font(.footnote)
                            Button { store.startWorkout(r) } label: {
                                Label("Start routine", systemImage: "play.fill").frame(maxWidth: .infinity).padding(.vertical, 6)
                            }
                            .buttonStyle(PrimaryButtonStyle())
                        }
                    }
                }
                .padding()
            }
            .screenBackground()
            .navigationTitle("Lift")
            .sheet(item: $editing) { r in RoutineEditorView(routine: r) }
            .sheet(isPresented: $showLibrary) { ExercisePickerView(mode: .browse) { _ in } }
        }
    }
}

// MARK: - Active workout

struct ActiveWorkoutView: View {
    @EnvironmentObject var store: AppStore
    @State private var showPicker = false
    @State private var confirmFinish = false
    @State private var confirmDiscard = false
    @Binding var summary: AppStore.Summary?
    @State private var restMenu = false

    var body: some View {
        if let a = store.state.active {
            ScrollView {
                VStack(alignment: .leading, spacing: 14) {
                    header(a)
                    TextField("Workout name", text: Binding(
                        get: { store.state.active?.name ?? "" },
                        set: { v in store.state.active?.name = v }))
                        .font(.title2.weight(.bold)).fontDesign(.serif)
                    if a.exercises.isEmpty {
                        Card { Text("Empty session. Add your first exercise. SBL picks are marked.").foregroundStyle(Color.muted) }
                    }
                    ForEach(a.exercises) { ex in
                        ExerciseBlock(exUid: ex.id)
                    }
                    Button { showPicker = true } label: {
                        Label("Add Exercise", systemImage: "plus").font(.headline).frame(maxWidth: .infinity).padding(.vertical, 12)
                    }
                    .buttonStyle(PrimaryButtonStyle())
                    Button(role: .destructive) { confirmDiscard = true } label: {
                        Text("Discard Workout").frame(maxWidth: .infinity).padding(.vertical, 10)
                    }
                    .buttonStyle(GhostButtonStyle())
                }
                .padding()
            }
            .scrollDismissesKeyboard(.interactively)
            .screenBackground()
            .navigationTitle("Log Workout")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItemGroup(placement: .topBarTrailing) {
                    Button { store.togglePause() } label: { Image(systemName: a.clock.isPaused ? "play.fill" : "pause.fill") }
                    Button { restMenu = true } label: { Image(systemName: "timer") }
                    Button("Finish") { confirmFinish = true }.buttonStyle(PrimaryButtonStyle())
                }
                ToolbarItemGroup(placement: .keyboard) {
                    Spacer()
                    Button("Done") { UIApplication.shared.sendAction(#selector(UIResponder.resignFirstResponder), to: nil, from: nil, for: nil) }
                }
            }
            .sheet(isPresented: $showPicker) { ExercisePickerView(mode: .add) { id in store.addExercise(id); store.say(store.exercise(id).name + " added.") } }
            .confirmationDialog("Rest timer", isPresented: $restMenu) {
                ForEach([60, 90, 120, 150, 180, 240], id: \.self) { s in Button("Start \(Logic.clockText(Double(s)))") { store.startRest(s); store.syncLiveActivity() } }
                if a.rest != nil { Button("Skip rest", role: .destructive) { store.skipRest() } }
            }
            .alert(finishTitle(a), isPresented: $confirmFinish) {
                Button("Finish") { finish() }
                Button("Keep going", role: .cancel) {}
            } message: { Text(finishMessage(a)) }
            .alert("Discard this workout?", isPresented: $confirmDiscard) {
                Button("Discard", role: .destructive) { store.discardWorkout() }
                Button("Cancel", role: .cancel) {}
            }
        }
    }

    func doneCount(_ a: ActiveWorkout) -> Int { a.exercises.reduce(0) { $0 + $1.sets.filter { $0.done }.count } }
    func finishTitle(_ a: ActiveWorkout) -> String { doneCount(a) == 0 ? "No sets completed" : "Finish session?" }
    func finishMessage(_ a: ActiveWorkout) -> String {
        if doneCount(a) == 0 { return "Tick at least one set to save this session." }
        let left = a.exercises.reduce(0) { $0 + $1.sets.filter { !$0.done }.count }
        return left == 0 ? "Lock it in." : "\(left) set\(left == 1 ? " is" : "s are") not ticked and will not be saved."
    }
    func finish() {
        if let s = store.finishWorkout() { summary = s }
    }

    @ViewBuilder func header(_ a: ActiveWorkout) -> some View {
        TimelineView(.periodic(from: .now, by: 1)) { ctx in
            let vol = a.exercises.reduce(0.0) { t, ex in t + ex.sets.filter { $0.done && !$0.isWarmup }.reduce(0) { $0 + ($1.weight ?? 0) * Double($1.reps ?? 0) } }
            let sets = a.exercises.reduce(0) { $0 + $1.sets.filter { $0.done && !$0.isWarmup }.count }
            VStack(spacing: 10) {
                HStack(spacing: 10) {
                    stat("Duration", Logic.clockText(a.clock.elapsed(ctx.date)), accent: true)
                    stat("Volume", store.vol(vol))
                    stat("Sets", "\(sets)")
                }
                if a.clock.isPaused {
                    Label("Paused. Timer and rest are frozen. Aura preserved.", systemImage: "pause.circle.fill")
                        .font(.subheadline.weight(.semibold)).foregroundStyle(Color.plate)
                }
                if let r = a.rest {
                    let left = r.left(ctx.date)
                    HStack {
                        Text("Rest").font(.headline)
                        Text(Logic.clockText(left)).font(.title2.weight(.bold)).fontDesign(.serif).monospacedDigit()
                            .foregroundStyle(left <= 0 ? Color.ok : Color.iron)
                        Spacer()
                        Button("-15s") { store.adjustRest(-15) }.buttonStyle(GhostButtonStyle())
                        Button("+15s") { store.adjustRest(15) }.buttonStyle(GhostButtonStyle())
                        Button("Skip") { store.skipRest() }.buttonStyle(GhostButtonStyle())
                    }
                    ProgressView(value: max(0, min(1, 1 - left / max(1, r.total)))).tint(.plate)
                }
            }
            .padding(14)
            .background(RoundedRectangle(cornerRadius: 16).fill(a.clock.isPaused ? Color.soft : Color.card))
            .overlay(RoundedRectangle(cornerRadius: 16).stroke(Color.line))
        }
    }
    func stat(_ label: String, _ value: String, accent: Bool = false) -> some View {
        VStack(alignment: .leading, spacing: 2) {
            Text(label).font(.caption).foregroundStyle(Color.muted)
            Text(value).font(.title3.weight(.bold)).fontDesign(.serif).monospacedDigit().foregroundStyle(accent ? Color.plate : Color.iron)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }
}

struct ExerciseBlock: View {
    @EnvironmentObject var store: AppStore
    let exUid: String
    @State private var showNote = false

    var body: some View {
        if let ei = store.exIndex(exUid), let ex = store.state.active?.exercises[ei] {
            let e = store.exercise(ex.exId)
            let prev = Logic.previousSets(store.state.workouts, ex.exId)
            Card(padding: 12) {
                HStack(spacing: 10) {
                    ExerciseAvatar(name: e.name)
                    VStack(alignment: .leading, spacing: 2) {
                        Text(e.name).font(.headline).foregroundStyle(Color.plate)
                        HStack(spacing: 6) {
                            if e.sbl { Badge(text: "SBL") }
                            Text(e.muscle + (ex.target.isEmpty ? "" : " · target \(ex.target) reps")).font(.caption).foregroundStyle(Color.muted)
                        }
                    }
                    Spacer()
                    Menu {
                        Button { showNote.toggle() } label: { Label("Note", systemImage: "square.and.pencil") }
                        Menu("Rest timer") {
                            ForEach([0, 60, 90, 120, 150, 180, 240], id: \.self) { s in
                                Button(s == 0 ? "Off" : Logic.clockText(Double(s))) { store.mutateActive { $0.exercises[ei].restSec = s } }
                            }
                        }
                        Button { store.mutateActive { if ei > 0 { $0.exercises.swapAt(ei, ei - 1) } } } label: { Label("Move up", systemImage: "arrow.up") }
                        Button { store.mutateActive { if ei < $0.exercises.count - 1 { $0.exercises.swapAt(ei, ei + 1) } } } label: { Label("Move down", systemImage: "arrow.down") }
                        Button(role: .destructive) { store.mutateActive { $0.exercises.remove(at: ei) } } label: { Label("Remove exercise", systemImage: "trash") }
                    } label: { Image(systemName: "ellipsis").frame(width: 36, height: 36) }
                }
                if !e.cue.isEmpty { Text(e.cue).font(.caption).foregroundStyle(Color.muted) }
                Label("Rest: " + (ex.restSec == 0 ? "OFF" : Logic.clockText(Double(ex.restSec))), systemImage: "timer").font(.caption).foregroundStyle(Color.steel)
                if showNote || !ex.notes.isEmpty {
                    TextField("Seat height, grip, cues...", text: Binding(
                        get: { store.state.active?.exercises[safe: ei]?.notes ?? "" },
                        set: { v in store.state.active?.exercises[ei].notes = v }))
                        .textFieldStyle(.roundedBorder)
                }
                HStack {
                    Text("SET").frame(width: 40)
                    Text("PREVIOUS").frame(maxWidth: .infinity)
                    Text(store.unit.rawValue.uppercased()).frame(width: 70)
                    Text("REPS").frame(width: 56)
                    Image(systemName: "checkmark").frame(width: 40)
                }
                .font(.caption2.weight(.bold)).foregroundStyle(Color.muted)
                ForEach(Array(ex.sets.enumerated()), id: \.element.id) { j, st in
                    SetRow(ei: ei, exUid: ex.id, set: st, number: workNumber(ex.sets, j), prev: j < prev.count ? prev[j] : nil)
                }
                Button {
                    store.mutateActive { a in
                        let last = a.exercises[ei].sets.last
                        a.exercises[ei].sets.append(SetEntry(weight: last?.weight, prevReps: last?.reps ?? last?.prevReps, prevWeight: last?.prevWeight))
                    }
                } label: {
                    Label("Add Set", systemImage: "plus").frame(maxWidth: .infinity).padding(.vertical, 6)
                }
                .buttonStyle(GhostButtonStyle())
            }
        }
    }
    func workNumber(_ sets: [SetEntry], _ j: Int) -> String {
        if sets[j].isWarmup { return "W" }
        return "\(sets[0...j].filter { !$0.isWarmup }.count)"
    }
}

struct SetRow: View {
    @EnvironmentObject var store: AppStore
    let ei: Int
    let exUid: String
    let set: SetEntry
    let number: String
    let prev: LoggedSet?

    var body: some View {
        let unit = store.unit
        HStack {
            Menu {
                Button(set.isWarmup ? "Make work set" : "Make warm-up set") { edit { $0.isWarmup.toggle() } }
                Menu("Reps in reserve") {
                    ForEach(0...4, id: \.self) { r in Button("\(r) RIR") { edit { $0.rir = r } } }
                    Button("Clear") { edit { $0.rir = nil } }
                }
                Button(role: .destructive) {
                    store.mutateActive { a in a.exercises[ei].sets.removeAll { $0.id == set.id } }
                } label: { Label("Delete set", systemImage: "trash") }
            } label: {
                VStack(spacing: 0) {
                    Text(number).font(.headline).foregroundStyle(set.isWarmup ? Color.plate : Color.iron)
                    if let r = set.rir { Text("@\(r)").font(.caption2).foregroundStyle(Color.muted) }
                }
                .frame(width: 40, height: 36)
                .background(RoundedRectangle(cornerRadius: 8).fill(Color.field))
            }
            Text(prev.map { ($0.weight > 0 ? Logic.fmt(Logic.toDisplayWeight($0.weight, unit), 1) + " x " : "") + "\($0.reps)" } ?? "-")
                .font(.subheadline.monospacedDigit()).foregroundStyle(Color.muted).frame(maxWidth: .infinity)
            NumberField(placeholder: set.prevWeight.map { Logic.fmt(Logic.toDisplayWeight($0, unit), 1) } ?? "0", value: Binding(
                get: { set.weight.map { Logic.toDisplayWeight($0, unit) } },
                set: { v in edit { $0.weight = v.map { Logic.fromDisplayWeight($0, unit) } } }))
                .frame(width: 70, height: 36)
                .background(RoundedRectangle(cornerRadius: 8).fill(Color.field))
            NumberField(placeholder: set.prevReps.map(String.init) ?? "", value: Binding(
                get: { set.reps.map(Double.init) },
                set: { v in edit { $0.reps = v.map { Int($0) } } }), decimals: false)
                .frame(width: 56, height: 36)
                .background(RoundedRectangle(cornerRadius: 8).fill(Color.field))
            Button {
                if let err = store.toggleSet(exUid: exUid, setId: set.id) { store.say(err) }
            } label: {
                Image(systemName: "checkmark").font(.headline)
                    .foregroundStyle(set.done ? Color.black : Color.muted)
                    .frame(width: 40, height: 36)
                    .background(RoundedRectangle(cornerRadius: 8).fill(set.done ? Color.ok : Color.field))
            }
            .buttonStyle(.plain)
            .accessibilityLabel(set.done ? "Set done" : "Mark set done")
        }
        .padding(.vertical, 2)
        .background(set.done ? Color.ok.opacity(0.12) : Color.clear)
    }

    func edit(_ f: (inout SetEntry) -> Void) {
        guard let si = store.state.active?.exercises[safe: ei]?.sets.firstIndex(where: { $0.id == set.id }) else { return }
        store.mutateActive { f(&$0.exercises[ei].sets[si]) }
    }
}

extension Array {
    subscript(safe i: Int) -> Element? { indices.contains(i) ? self[i] : nil }
}

// MARK: - Summary

struct WorkoutSummaryView: View {
    @EnvironmentObject var store: AppStore
    @Environment(\.dismiss) private var dismiss
    let summary: AppStore.Summary

    var body: some View {
        let w = summary.workout
        let before = Logic.benchRank(summary.benchBefore, store.unit)
        let now = store.benchRank
        let best = store.benchBest
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 14) {
                    Text(summary.prs.isEmpty ? "Solid work. Consistency is how you ascend."
                         : "You mogged your past self with \(summary.prs.count) PR\(summary.prs.count == 1 ? "" : "s"). Gains maxxing confirmed.")
                        .font(.title3)
                    HStack(spacing: 10) {
                        StatTile(value: Logic.durationWords(w.durationSec), label: "time")
                        StatTile(value: store.vol(Logic.volume(w)), label: "volume")
                        StatTile(value: "\(Logic.setCount(w))", label: "work sets")
                    }
                    if now.index > before.index {
                        Label("RANKED UP: \(now.name). \(now.line)", systemImage: "crown.fill").font(.headline).foregroundStyle(Color.plate)
                    } else if best.e1rm > summary.benchBefore + 0.01 {
                        Label("NEW BENCH PR: \(store.w(best.e1rm)) e1RM. You mog.", systemImage: "flame.fill").font(.headline).foregroundStyle(Color.plate)
                    }
                    ForEach(summary.prs) { p in
                        Card(padding: 12) {
                            HStack {
                                VStack(alignment: .leading) {
                                    Text(store.exercise(p.exId).name).font(.headline)
                                    Text(p.kind == "weight" ? "Heaviest weight: \(store.w(p.value))" : p.kind == "e1rm" ? "Best estimated 1RM: \(store.w(p.value))" : "Most reps: \(Int(p.value))")
                                        .font(.caption).foregroundStyle(Color.muted)
                                }
                                Spacer()
                                Badge(text: "PR")
                            }
                        }
                    }
                    BenchLede().foregroundStyle(Color.muted)
                    Button("Save as routine") { store.saveRoutine(store.routineFrom(w)); store.say("Routine saved.") }.buttonStyle(GhostButtonStyle())
                }
                .padding()
            }
            .screenBackground()
            .navigationTitle("Session locked in")
            .toolbar { ToolbarItem(placement: .confirmationAction) { Button("Done") { dismiss() } } }
        }
    }
}
