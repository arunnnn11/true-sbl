import SwiftUI

struct ExercisePickerView: View {
    enum Mode { case add, browse }
    @EnvironmentObject var store: AppStore
    @Environment(\.dismiss) private var dismiss
    let mode: Mode
    let onPick: (String) -> Void

    @State private var q = ""
    @State private var muscle = "All"
    @State private var sblOnly = false
    @State private var showCustom = false

    var body: some View {
        let muscles = ["All"] + Array(NSOrderedSet(array: store.allExercises.map(\.muscle))).compactMap { $0 as? String }
        let query = q.trimmingCharacters(in: .whitespaces).lowercased()
        let list = store.allExercises.filter {
            (muscle == "All" || $0.muscle == muscle) && (!sblOnly || $0.sbl) &&
            (query.isEmpty || "\($0.name) \($0.muscle) \($0.equip)".lowercased().contains(query))
        }
        NavigationStack {
            List {
                Section {
                    Toggle("SBL set only", isOn: $sblOnly)
                    ScrollView(.horizontal, showsIndicators: false) {
                        HStack {
                            ForEach(muscles, id: \.self) { m in
                                Button(m) { muscle = m }
                                    .buttonStyle(GhostButtonStyle(selected: muscle == m))
                            }
                        }
                    }
                }
                Section {
                    if list.isEmpty { Text("No match. Add it as a custom exercise.").foregroundStyle(Color.muted) }
                    ForEach(list) { e in
                        HStack(alignment: .top) {
                            ExerciseAvatar(name: e.name, size: 34)
                            VStack(alignment: .leading, spacing: 2) {
                                Text(e.name).font(.headline)
                                Text("\(e.muscle) · \(e.equip)" + (e.custom ? " · custom" : "")).font(.caption).foregroundStyle(Color.muted)
                                if !e.cue.isEmpty { Text(e.cue).font(.caption2).foregroundStyle(Color.muted) }
                            }
                            Spacer()
                            if e.sbl { Badge(text: "SBL") }
                            if mode == .add {
                                Button { onPick(e.id); dismiss() } label: { Image(systemName: "plus.circle.fill").font(.title2) }
                                    .buttonStyle(.plain).foregroundStyle(Color.plate)
                            }
                        }
                        .swipeActions {
                            if mode == .browse && e.custom {
                                Button(role: .destructive) { store.state.customExercises.removeAll { $0.id == e.id } } label: { Label("Delete", systemImage: "trash") }
                            }
                        }
                    }
                }
            }
            .searchable(text: $q, prompt: "Search exercises")
            .screenBackground()
            .navigationTitle(mode == .browse ? "Exercise library" : "Add exercise")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Close") { dismiss() } }
                ToolbarItem(placement: .primaryAction) { Button { showCustom = true } label: { Label("Custom", systemImage: "plus") } }
            }
            .sheet(isPresented: $showCustom) { CustomExerciseView() }
            .onAppear { sblOnly = store.settings.sblOnly }
        }
    }
}

struct CustomExerciseView: View {
    @EnvironmentObject var store: AppStore
    @Environment(\.dismiss) private var dismiss
    @State private var name = ""
    @State private var muscle = "Chest"
    @State private var equip = "Machine"
    @State private var sbl = false

    var body: some View {
        let muscles = Array(NSOrderedSet(array: Library.exercises.map(\.muscle))).compactMap { $0 as? String } + ["Other"]
        NavigationStack {
            Form {
                TextField("Name", text: $name)
                Picker("Muscle", selection: $muscle) { ForEach(muscles, id: \.self) { Text($0) } }
                Picker("Equipment", selection: $equip) {
                    ForEach(["Machine", "Cable", "Barbell", "Dumbbell", "Smith machine", "Bodyweight", "Plate", "Other"], id: \.self) { Text($0) }
                }
                Toggle("Counts as SBL (stretch-focused, stable)", isOn: $sbl)
            }
            .screenBackground()
            .navigationTitle("Custom exercise")
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Back") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Save") {
                        let n = name.trimmingCharacters(in: .whitespaces)
                        guard !n.isEmpty else { return }
                        store.state.customExercises.append(Exercise(id: "custom-" + Logic.uid(), name: String(n.prefix(60)), muscle: muscle, equip: equip, sbl: sbl, cue: "", custom: true))
                        store.say("\(n) saved.")
                        dismiss()
                    }
                }
            }
        }
    }
}

struct RoutineEditorView: View {
    @EnvironmentObject var store: AppStore
    @Environment(\.dismiss) private var dismiss
    @State var routine: Routine
    @State private var showPicker = false
    @State private var confirmDelete = false

    init(routine: Routine) { _routine = State(initialValue: routine) }

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    TextField("Name, e.g. Push day", text: $routine.name)
                    TextField("Note", text: $routine.note)
                }
                Section("Exercises") {
                    if routine.exercises.isEmpty { Text("No exercises yet.").foregroundStyle(Color.muted) }
                    ForEach($routine.exercises) { $item in
                        VStack(alignment: .leading, spacing: 8) {
                            Text(store.exercise(item.exId).name).font(.headline)
                            HStack {
                                Stepper("Sets \(item.sets)", value: $item.sets, in: 1...10)
                            }
                            HStack {
                                Text("Reps")
                                TextField("4-8", text: $item.reps).textFieldStyle(.roundedBorder).frame(width: 80)
                                Spacer()
                                Text("Rest")
                                Picker("", selection: $item.rest) {
                                    ForEach([0, 60, 90, 120, 150, 180, 240, 300], id: \.self) { Text($0 == 0 ? "Off" : Logic.clockText(Double($0))).tag($0) }
                                }
                                .labelsHidden()
                            }
                        }
                    }
                    .onDelete { routine.exercises.remove(atOffsets: $0) }
                    .onMove { routine.exercises.move(fromOffsets: $0, toOffset: $1) }
                    Button { showPicker = true } label: { Label("Add exercise", systemImage: "plus") }
                }
                if !routine.id.isEmpty {
                    Section { Button("Delete routine", role: .destructive) { confirmDelete = true } }
                }
            }
            .screenBackground()
            .navigationTitle(routine.id.isEmpty ? "New routine" : "Edit routine")
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Save") {
                        var r = routine
                        r.name = r.name.trimmingCharacters(in: .whitespaces)
                        if r.name.isEmpty { r.name = "My routine" }
                        if r.id.isEmpty { r.id = Logic.uid() }
                        store.saveRoutine(r)
                        dismiss()
                    }
                }
                ToolbarItem(placement: .topBarLeading) { EditButton() }
            }
            .sheet(isPresented: $showPicker) {
                ExercisePickerView(mode: .add) { id in routine.exercises.append(RoutineItem(exId: id, sets: 3, reps: "4-8", rest: store.settings.restSec)) }
            }
            .alert("Delete \(routine.name)?", isPresented: $confirmDelete) {
                Button("Delete", role: .destructive) { store.deleteRoutine(routine.id); dismiss() }
                Button("Cancel", role: .cancel) {}
            }
        }
    }
}

struct WorkoutDetailView: View {
    @EnvironmentObject var store: AppStore
    @Environment(\.dismiss) private var dismiss
    let workout: Workout
    @State private var confirmDelete = false

    var body: some View {
        List {
            Section {
                Text("\(workout.startedAt.formatted(date: .complete, time: .shortened)) · \(Logic.durationWords(workout.durationSec)) · \(store.vol(Logic.volume(workout)))")
                    .font(.subheadline).foregroundStyle(Color.muted)
            }
            ForEach(Array(workout.exercises.enumerated()), id: \.offset) { _, ex in
                Section(store.exercise(ex.exId).name) {
                    if !ex.notes.isEmpty { Text(ex.notes).font(.caption).foregroundStyle(Color.muted) }
                    ForEach(Array(ex.sets.enumerated()), id: \.offset) { j, st in
                        HStack {
                            Text(st.isWarmup ? "W" : "\(ex.sets[0...j].filter { !$0.isWarmup }.count)").frame(width: 28).foregroundStyle(st.isWarmup ? Color.plate : Color.iron)
                            Text((st.weight > 0 ? store.w(st.weight) + " x " : "") + "\(st.reps) reps" + (st.rir.map { " @ \($0) RIR" } ?? ""))
                            Spacer()
                            Text("e1RM " + (st.weight > 0 ? store.w(Logic.e1rm(st.weight, st.reps)) : "-")).font(.caption).foregroundStyle(Color.muted)
                        }
                    }
                }
            }
            Section {
                Button { store.startWorkout(store.routineFrom(workout)) } label: { Label("Repeat this workout", systemImage: "play.fill") }
                    .disabled(store.state.active != nil)
                Button("Save as routine") { store.saveRoutine(store.routineFrom(workout)); store.say("Routine saved.") }
                Button("Delete workout", role: .destructive) { confirmDelete = true }
            }
        }
        .screenBackground()
        .navigationTitle(workout.name)
        .alert("Delete this workout?", isPresented: $confirmDelete) {
            Button("Delete", role: .destructive) { store.state.workouts.removeAll { $0.id == workout.id }; dismiss() }
            Button("Cancel", role: .cancel) {}
        }
    }
}
