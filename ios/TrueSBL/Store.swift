import Foundation
import Security
import SwiftUI
import UIKit
import UserNotifications

/// Offline-first app state. Everything lives in one JSON file in Application Support.
/// The Claude API key lives in the Keychain, never in that file.
@MainActor
final class AppStore: ObservableObject {
    static let shared = AppStore()

    @Published var state: AppState {
        didSet { scheduleSave() }
    }
    @Published var toast: String? = nil

    private var saveTask: Task<Void, Never>? = nil
    private var liveTask: Task<Void, Never>? = nil

    private static var fileURL: URL {
        let dir = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
        try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        return dir.appendingPathComponent("truesbl.json")
    }
    private static let encoder: JSONEncoder = {
        let e = JSONEncoder(); e.dateEncodingStrategy = .millisecondsSince1970; return e
    }()
    private static let decoder: JSONDecoder = {
        let d = JSONDecoder(); d.dateDecodingStrategy = .millisecondsSince1970; return d
    }()

    private init() {
        if let data = try? Data(contentsOf: Self.fileURL), let s = try? Self.decoder.decode(AppState.self, from: data) {
            state = s
        } else {
            state = AppState()
        }
    }

    // MARK: persistence
    private func scheduleSave() {
        saveTask?.cancel()
        saveTask = Task { [weak self] in
            try? await Task.sleep(nanoseconds: 400_000_000)
            guard !Task.isCancelled else { return }
            self?.saveNow()
        }
    }
    func saveNow() {
        guard let data = try? Self.encoder.encode(state) else { return }
        try? data.write(to: Self.fileURL, options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
    }
    func exportData() -> Data? {
        let e = JSONEncoder(); e.dateEncodingStrategy = .millisecondsSince1970; e.outputFormatting = [.prettyPrinted, .sortedKeys]
        return try? e.encode(state)
    }
    func importData(_ data: Data) -> Bool {
        guard let s = try? Self.decoder.decode(AppState.self, from: data) else { return false }
        state = s
        saveNow()
        syncLiveActivity()
        return true
    }

    func say(_ msg: String) {
        toast = msg
        Task { [weak self] in
            try? await Task.sleep(nanoseconds: 2_200_000_000)
            if self?.toast == msg { self?.toast = nil }
        }
    }

    // MARK: lookups
    var settings: Settings { state.settings }
    var unit: WeightUnit { state.settings.unit }
    var allExercises: [Exercise] { Library.exercises + state.customExercises }
    func exercise(_ id: String) -> Exercise {
        allExercises.first { $0.id == id } ?? Exercise(id: id, name: id, muscle: "Other", equip: "Other", sbl: false, cue: "")
    }
    func w(_ kg: Double) -> String { Logic.weightText(kg, unit) }
    func vol(_ kg: Double) -> String { Logic.volumeText(kg, unit) }
    var benchBest: Logic.BenchBest { Logic.benchBest(state.workouts) }
    var benchRank: Logic.RankInfo { Logic.benchRank(benchBest.e1rm, unit) }

    func nextRoutine() -> Routine? {
        let rs = state.routines
        guard !rs.isEmpty else { return nil }
        guard let last = state.workouts.filter({ $0.routineId != nil }).max(by: { $0.startedAt < $1.startedAt }),
              let i = rs.firstIndex(where: { $0.id == last.routineId }) else { return rs[0] }
        return rs[(i + 1) % rs.count]
    }

    // MARK: workout
    func makeExercise(_ exId: String, sets n: Int, reps: String, rest: Int) -> ActiveExercise {
        let prev = Logic.previousSets(state.workouts, exId)
        var sets: [SetEntry] = []
        for i in 0..<max(1, n) {
            let p = i < prev.count ? prev[i] : prev.last
            sets.append(SetEntry(weight: p?.weight, prevReps: p?.reps, prevWeight: p?.weight))
        }
        return ActiveExercise(exId: exId, target: reps, restSec: rest, sets: sets)
    }

    func startWorkout(_ routine: Routine?) {
        let now = Date()
        let df = DateFormatter(); df.dateFormat = "d MMM"
        var a = ActiveWorkout(name: routine?.name ?? "Workout " + df.string(from: now), routineId: routine?.id, clock: Clock(startedAt: now))
        if let r = routine { a.exercises = r.exercises.map { makeExercise($0.exId, sets: $0.sets, reps: $0.reps, rest: $0.rest) } }
        state.active = a
        let bench = routine?.exercises.contains { Logic.benchIds.contains($0.exId) } ?? false
        say(bench ? "Bench day. Unrack with aura." : routine != nil ? "Session started. Time to ascend." : "Empty session started. Add exercises.")
        Notifier.requestIfNeeded()
        syncLiveActivity()
    }

    func addExercise(_ exId: String) {
        guard state.active != nil else { return }
        state.active!.exercises.append(makeExercise(exId, sets: 3, reps: "4-8", rest: state.settings.restSec))
        syncLiveActivity()
    }

    func mutateActive(_ f: (inout ActiveWorkout) -> Void) {
        guard var a = state.active else { return }
        f(&a)
        state.active = a
        syncLiveActivity()
    }

    func exIndex(_ exUid: String) -> Int? { state.active?.exercises.firstIndex { $0.id == exUid } }

    /// Toggles a set. Returns an error message when the set cannot be ticked yet.
    @discardableResult
    func toggleSet(exUid: String, setId: String) -> String? {
        guard let a = state.active, let ei = a.exercises.firstIndex(where: { $0.id == exUid }),
              let si = a.exercises[ei].sets.firstIndex(where: { $0.id == setId }) else { return nil }
        var ex = a.exercises[ei]
        var st = ex.sets[si]
        if !st.done {
            if st.reps == nil {
                if let p = st.prevReps, p > 0 { st.reps = p } else { return "Enter reps first." }
            }
            if (st.reps ?? 0) <= 0 { return "Reps must be above 0." }
            if st.weight == nil { st.weight = 0 }
        }
        st.done.toggle()
        ex.sets[si] = st
        state.active!.exercises[ei] = ex
        if st.done {
            let rest = st.isWarmup ? min(60, ex.restSec) : ex.restSec
            if rest > 0 { startRest(rest) }
            UIImpactFeedbackGenerator(style: .medium).impactOccurred()
        }
        syncLiveActivity()
        return nil
    }

    /// The first unticked set in workout order: what the Live Activity shows.
    func currentSet() -> (ex: ActiveExercise, set: SetEntry, number: Int)? {
        guard let a = state.active else { return nil }
        for ex in a.exercises {
            if let i = ex.sets.firstIndex(where: { !$0.done }) { return (ex, ex.sets[i], i + 1) }
        }
        return nil
    }

    /// Called by the check button on the lock screen.
    func completeSetFromLiveActivity(setId: String) {
        guard let cur = currentSet() else { syncLiveActivity(); return }
        // Tick the set the card showed; if it is stale or already done, tick the current one.
        var ex = cur.ex, st = cur.set
        if !setId.isEmpty, let a = state.active {
            for e in a.exercises { if let s = e.sets.first(where: { $0.id == setId && !$0.done }) { ex = e; st = s } }
        }
        // From the lock screen there is no keyboard: use what the card displayed.
        if st.reps == nil {
            st.reps = st.prevReps ?? Int(ex.target.split(separator: "-").first ?? "") ?? 1
        }
        if st.weight == nil { st.weight = st.prevWeight ?? 0 }
        mutateActiveSet(exUid: ex.id, set: st)
        toggleSet(exUid: ex.id, setId: st.id)
        saveNow()
    }

    private func mutateActiveSet(exUid: String, set: SetEntry) {
        guard let ei = exIndex(exUid), let si = state.active?.exercises[ei].sets.firstIndex(where: { $0.id == set.id }) else { return }
        state.active!.exercises[ei].sets[si] = set
    }

    func startRest(_ sec: Int) {
        guard let a = state.active else { return }
        let now = Date()
        state.active!.rest = RestTimer(endsAt: now.addingTimeInterval(Double(sec)), total: Double(sec), pausedLeft: a.clock.isPaused ? Double(sec) : nil)
        scheduleRestAlert()
    }
    func adjustRest(_ d: Int) {
        guard var r = state.active?.rest else { return }
        if let l = r.pausedLeft { r.pausedLeft = max(0, l + Double(d)) } else { r.endsAt = r.endsAt.addingTimeInterval(Double(d)) }
        r.total = max(r.total + Double(d), 1)
        state.active!.rest = r
        scheduleRestAlert()
        syncLiveActivity()
    }
    func skipRest() {
        state.active?.rest = nil
        Notifier.cancelRest()
        syncLiveActivity()
    }
    private func scheduleRestAlert() {
        Notifier.cancelRest()
        guard state.settings.restAlerts, let r = state.active?.rest, r.pausedLeft == nil else { return }
        let next = currentSet().map { exercise($0.ex.exId).name + ", set \($0.number)" } ?? "Next set"
        Notifier.scheduleRest(at: r.endsAt, body: "Rest over. \(next). Lock in.")
    }

    func togglePause() {
        guard let a = state.active else { return }
        if a.clock.isPaused { resume() } else { pause() }
    }
    func pause() {
        let now = Date()
        mutateActive { $0.clock.pause(now); $0.rest?.pause(now) }
        Notifier.cancelRest()
        say("Paused. Timer frozen. Aura preserved.")
    }
    func resume() {
        let now = Date()
        mutateActive { $0.clock.resume(now); $0.rest?.resume(now) }
        scheduleRestAlert()
        say("Resumed. We are so back.")
    }

    struct Summary: Identifiable {
        let id = UUID()
        let workout: Workout
        let prs: [Logic.PR]
        let benchBefore: Double
    }

    /// Saves the session. Returns nil when no set is ticked.
    func finishWorkout() -> Summary? {
        guard let a = state.active else { return nil }
        let now = Date()
        let w = Workout(
            id: a.id, name: a.name.trimmingCharacters(in: .whitespaces).isEmpty ? "Workout" : a.name, routineId: a.routineId,
            startedAt: a.clock.startedAt, endedAt: now, durationSec: Int(a.clock.elapsed(now).rounded()),
            exercises: a.exercises.compactMap { ex -> LoggedExercise? in
                let sets = ex.sets.filter { $0.done && ($0.reps ?? 0) > 0 }
                    .map { LoggedSet(weight: $0.weight ?? 0, reps: $0.reps ?? 0, rir: $0.rir, isWarmup: $0.isWarmup) }
                return sets.isEmpty ? nil : LoggedExercise(exId: ex.exId, notes: ex.notes, sets: sets)
            })
        guard !w.exercises.isEmpty else { return nil }
        let prior = state.workouts
        let prs = Logic.findPRs(w, prior: prior)
        var saved = w
        saved.prs = prs.count
        let before = Logic.benchBest(prior).e1rm
        state.workouts.append(saved)
        state.active = nil
        Notifier.cancelRest()
        LiveActivityManager.shared.end()
        saveNow()
        if state.settings.healthEnabled && state.settings.healthWrite {
            let kg = state.settings.bodyKg
            Task { await HealthSync.shared.saveLifting(saved, bodyKg: kg) }
        }
        return Summary(workout: saved, prs: prs, benchBefore: before)
    }
    func discardWorkout() {
        state.active = nil
        Notifier.cancelRest()
        LiveActivityManager.shared.end()
        say("Session discarded.")
    }

    // MARK: live activity
    func liveState() -> WorkoutActivityAttributes.ContentState? {
        guard let a = state.active else { return nil }
        let now = Date()
        let elapsed = a.clock.elapsed(now)
        let total = a.exercises.reduce(0) { $0 + $1.sets.count }
        let done = a.exercises.reduce(0) { $0 + $1.sets.filter(\.done).count }
        var cs = WorkoutActivityAttributes.ContentState(
            setId: "", exerciseName: a.exercises.isEmpty ? "Add an exercise" : "All sets done", exerciseInitial: "S",
            setNumber: 0, setCount: 0, isWarmup: false, weightText: "", reps: 0,
            timerStart: now.addingTimeInterval(-elapsed), isPaused: a.clock.isPaused, pausedElapsed: elapsed,
            restEndsAt: nil, setsDone: done, setsTotal: total, allDone: true,
            accentHex: AppTheme.current.palette.accent, accentInkHex: AppTheme.current.palette.accentInk)
        if let r = a.rest, r.pausedLeft == nil, r.endsAt > now { cs.restEndsAt = r.endsAt }
        if let cur = currentSet() {
            let e = exercise(cur.ex.exId)
            cs.setId = cur.set.id
            cs.exerciseName = e.name
            cs.exerciseInitial = String(e.name.prefix(1))
            cs.setNumber = cur.number
            cs.setCount = cur.ex.sets.count
            cs.isWarmup = cur.set.isWarmup
            let kg = cur.set.weight ?? cur.set.prevWeight ?? 0
            cs.weightText = kg > 0 ? w(kg) : ""
            cs.reps = cur.set.reps ?? cur.set.prevReps ?? Int(cur.ex.target.split(separator: "-").first ?? "") ?? 0
            cs.allDone = false
        }
        return cs
    }
    func syncLiveActivity() {
        liveTask?.cancel()
        liveTask = Task { [weak self] in
            try? await Task.sleep(nanoseconds: 250_000_000)
            guard !Task.isCancelled, let self else { return }
            if let a = self.state.active, self.state.settings.liveActivity, let cs = self.liveState() {
                LiveActivityManager.shared.upsert(workoutName: a.name, state: cs)
            } else {
                LiveActivityManager.shared.end()
            }
        }
    }

    /// Pushes the card immediately and waits; used by intents, where the app may be suspended right after.
    func flushLiveActivity() async {
        liveTask?.cancel()
        if state.active != nil, state.settings.liveActivity, let cs = liveState() {
            await LiveActivityManager.shared.updateNow(cs)
        } else {
            await LiveActivityManager.shared.endNow()
        }
    }

    // MARK: cardio
    func startCardio(_ type: String) {
        state.cardioActive = CardioActive(type: type, clock: Clock(startedAt: Date()))
        say("Cardiomaxxing. Clock is running.")
    }
    func toggleCardioPause() {
        guard var c = state.cardioActive else { return }
        if c.clock.isPaused { c.clock.resume() } else { c.clock.pause() }
        state.cardioActive = c
    }
    func cardioDraftFromLive() -> CardioEntry? {
        guard let c = state.cardioActive else { return nil }
        let sec = Int(c.clock.elapsed().rounded())
        return CardioEntry(type: c.type, startedAt: c.clock.startedAt, durationSec: max(1, sec), km: 0,
                           kcal: Logic.cardioCalories(c.type, sec: sec, km: 0, bodyKg: settings.bodyKg))
    }
    func saveCardio(_ e: CardioEntry, fromLive: Bool) {
        let isNew = !state.cardio.contains { $0.id == e.id }
        if let i = state.cardio.firstIndex(where: { $0.id == e.id }) { state.cardio[i] = e } else { state.cardio.append(e) }
        if isNew && state.settings.healthEnabled && state.settings.healthWrite { Task { await HealthSync.shared.saveCardio(e) } }
        if fromLive { state.cardioActive = nil }
        say("Cardio logged. Heart maxxing.")
    }

    func logBodyWeight(_ kg: Double) {
        state.weights.append(BodyWeight(t: Date(), kg: kg))
        state.settings.bodyKg = kg
        if state.settings.healthEnabled && state.settings.healthWrite { Task { await HealthSync.shared.saveBodyMass(kg, at: Date()) } }
        say("Weight logged.")
    }

    // MARK: food
    func saveFood(_ f: FoodEntry) {
        if let i = state.foods.firstIndex(where: { $0.id == f.id }) { state.foods[i] = f } else { state.foods.append(f) }
        say("Logged. Bench is built in the kitchen.")
    }
    func deleteFood(_ id: String) { state.foods.removeAll { $0.id == id } }

    // MARK: routines
    func saveRoutine(_ r: Routine) {
        if let i = state.routines.firstIndex(where: { $0.id == r.id }) { state.routines[i] = r } else { state.routines.append(r) }
    }
    func deleteRoutine(_ id: String) { state.routines.removeAll { $0.id == id } }
    func restorePresets() {
        for r in Library.routines.reversed() where !state.routines.contains(where: { $0.id == r.id }) { state.routines.insert(r, at: 0) }
        say("SBL presets restored.")
    }
    func routineFrom(_ w: Workout) -> Routine {
        Routine(id: Logic.uid(), name: w.name, note: "", exercises: w.exercises.map {
            RoutineItem(exId: $0.exId, sets: max(1, Logic.workSets($0).count), reps: "4-8", rest: state.settings.restSec)
        })
    }
}

// MARK: - Keychain for the Claude API key

enum Keychain {
    private static let service = "app.truesbl.apikey"
    static func get() -> String {
        let q: [String: Any] = [kSecClass as String: kSecClassGenericPassword, kSecAttrService as String: service,
                                kSecReturnData as String: true, kSecMatchLimit as String: kSecMatchLimitOne]
        var out: AnyObject?
        guard SecItemCopyMatching(q as CFDictionary, &out) == errSecSuccess, let d = out as? Data else { return "" }
        return String(data: d, encoding: .utf8) ?? ""
    }
    static func set(_ key: String) {
        let base: [String: Any] = [kSecClass as String: kSecClassGenericPassword, kSecAttrService as String: service]
        SecItemDelete(base as CFDictionary)
        let k = key.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !k.isEmpty else { return }
        var add = base
        add[kSecValueData as String] = Data(k.utf8)
        add[kSecAttrAccessible as String] = kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly
        SecItemAdd(add as CFDictionary, nil)
    }
}

// MARK: - Local notifications for the rest timer

enum Notifier {
    static let restId = "truesbl.rest"
    static func requestIfNeeded() {
        UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound]) { _, _ in }
    }
    static func scheduleRest(at date: Date, body: String) {
        let sec = date.timeIntervalSinceNow
        guard sec > 1 else { return }
        let c = UNMutableNotificationContent()
        c.title = "True SBL"
        c.body = body
        c.sound = .default
        c.interruptionLevel = .active
        let req = UNNotificationRequest(identifier: restId, content: c, trigger: UNTimeIntervalNotificationTrigger(timeInterval: sec, repeats: false))
        UNUserNotificationCenter.current().add(req)
    }
    static func cancelRest() {
        UNUserNotificationCenter.current().removePendingNotificationRequests(withIdentifiers: [restId])
    }
}
