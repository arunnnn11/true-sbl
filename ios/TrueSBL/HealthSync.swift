import Foundation
import HealthKit

/// Apple Health / Fitness link. Reads workouts (as cardio), steps, active energy, heart rate and body weight;
/// writes True SBL lifting sessions, cardio and weigh-ins back. Everything stays on the phone.
@MainActor
final class HealthSync: ObservableObject {
    static let shared = HealthSync()
    private let store = HKHealthStore()

    struct Today: Equatable { var steps = 0.0, activeKcal = 0.0, avgHR = 0.0, restingHR = 0.0, exerciseMin = 0.0 }
    @Published var today = Today()
    @Published var syncing = false
    @Published var lastError: String? = nil

    var isAvailable: Bool { HKHealthStore.isHealthDataAvailable() }

    private var readTypes: Set<HKObjectType> {
        var s: Set<HKObjectType> = [HKObjectType.workoutType()]
        for id in [HKQuantityTypeIdentifier.stepCount, .activeEnergyBurned, .heartRate, .restingHeartRate, .bodyMass,
                   .distanceWalkingRunning, .distanceCycling, .distanceSwimming, .appleExerciseTime] {
            if let t = HKObjectType.quantityType(forIdentifier: id) { s.insert(t) }
        }
        return s
    }
    private var writeTypes: Set<HKSampleType> {
        var s: Set<HKSampleType> = [HKObjectType.workoutType()]
        for id in [HKQuantityTypeIdentifier.activeEnergyBurned, .bodyMass, .distanceWalkingRunning, .distanceCycling] {
            if let t = HKObjectType.quantityType(forIdentifier: id) { s.insert(t) }
        }
        return s
    }

    /// Shows the iOS Health permission sheet. Returns false with `lastError` set when Health can't be used.
    func connect() async -> Bool {
        guard isAvailable else { lastError = "Apple Health is not available on this device."; return false }
        do {
            try await store.requestAuthorization(toShare: writeTypes, read: readTypes)
            lastError = nil
            return true
        } catch {
            let msg = error.localizedDescription
            lastError = msg.lowercased().contains("entitlement")
                ? "This build is not signed with the HealthKit capability. See \"Apple Health\" in ios/README.md (one line in Signing.xcconfig; needs the paid developer account)."
                : "Could not connect to Apple Health: \(msg)"
            return false
        }
    }

    // MARK: - Sync (pull)

    func syncNow(_ app: AppStore) async {
        guard app.state.settings.healthEnabled, isAvailable, !syncing else { return }
        syncing = true
        defer { syncing = false }
        let since = app.state.settings.healthLastSync?.addingTimeInterval(-3 * 86400) ?? Date().addingTimeInterval(-60 * 86400)
        await importWorkouts(app, since: since)
        await importBodyMass(app, since: since)
        await refreshToday()
        app.state.settings.healthLastSync = Date()
    }

    private func samples(_ type: HKSampleType, since: Date, limit: Int = HKObjectQueryNoLimit) async -> [HKSample] {
        await withCheckedContinuation { cont in
            let pred = HKQuery.predicateForSamples(withStart: since, end: nil, options: [])
            let sort = NSSortDescriptor(key: HKSampleSortIdentifierStartDate, ascending: false)
            let q = HKSampleQuery(sampleType: type, predicate: pred, limit: limit, sortDescriptors: [sort]) { _, res, _ in
                cont.resume(returning: res ?? [])
            }
            store.execute(q)
        }
    }

    /// Apple Watch / Fitness workouts become cardio entries. Strength sessions are skipped (log those here),
    /// and anything True SBL wrote itself is ignored so nothing is counted twice.
    private func importWorkouts(_ app: AppStore, since: Date) async {
        let mine = HKSource.default()
        let workouts = await samples(HKObjectType.workoutType(), since: since).compactMap { $0 as? HKWorkout }
        let known = Set(app.state.cardio.compactMap(\.healthId))
        var added = 0
        for w in workouts where w.sourceRevision.source != mine && !known.contains(w.uuid.uuidString) {
            guard let type = Self.cardioType(for: w.workoutActivityType) else { continue }
            let kcal = w.statistics(for: HKQuantityType(.activeEnergyBurned))?.sumQuantity()?.doubleValue(for: .kilocalorie()) ?? 0
            let km = (w.totalDistance?.doubleValue(for: .meterUnit(with: .kilo))) ?? 0
            let hr = w.statistics(for: HKQuantityType(.heartRate))?.averageQuantity()?.doubleValue(for: HKUnit.count().unitDivided(by: .minute()))
            var e = CardioEntry(type: type, startedAt: w.startDate, durationSec: Int(w.duration.rounded()), km: km,
                                kcal: kcal > 0 ? kcal.rounded() : Logic.cardioCalories(type, sec: Int(w.duration), km: km, bodyKg: app.settings.bodyKg),
                                kcalAuto: kcal <= 0, hr: hr.map { Int($0.rounded()) },
                                notes: "From Apple Health (\(w.sourceRevision.source.name))")
            e.healthId = w.uuid.uuidString
            app.state.cardio.append(e)
            added += 1
        }
        if added > 0 { app.say("Pulled \(added) workout\(added == 1 ? "" : "s") from Apple Health.") }
    }

    private func importBodyMass(_ app: AppStore, since: Date) async {
        guard let t = HKObjectType.quantityType(forIdentifier: .bodyMass) else { return }
        let mine = HKSource.default()
        let list = await samples(t, since: since).compactMap { $0 as? HKQuantitySample }
        let known = Set(app.state.weights.compactMap(\.healthId))
        for s in list where s.sourceRevision.source != mine && !known.contains(s.uuid.uuidString) {
            var bw = BodyWeight(t: s.startDate, kg: s.quantity.doubleValue(for: .gramUnit(with: .kilo)))
            bw.healthId = s.uuid.uuidString
            app.state.weights.append(bw)
        }
        if let latest = app.state.weights.max(by: { $0.t < $1.t }) { app.state.settings.bodyKg = latest.kg }
    }

    func refreshToday() async {
        let start = Calendar.current.startOfDay(for: Date())
        var t = Today()
        t.steps = await sum(.stepCount, .count(), since: start)
        t.activeKcal = await sum(.activeEnergyBurned, .kilocalorie(), since: start)
        t.exerciseMin = await sum(.appleExerciseTime, .minute(), since: start)
        let bpm = HKUnit.count().unitDivided(by: .minute())
        t.avgHR = await average(.heartRate, bpm, since: start)
        t.restingHR = await average(.restingHeartRate, bpm, since: start.addingTimeInterval(-86400))
        today = t
    }

    private func stats(_ id: HKQuantityTypeIdentifier, since: Date, options: HKStatisticsOptions) async -> HKStatistics? {
        guard let type = HKObjectType.quantityType(forIdentifier: id) else { return nil }
        return await withCheckedContinuation { cont in
            let pred = HKQuery.predicateForSamples(withStart: since, end: Date(), options: .strictStartDate)
            let q = HKStatisticsQuery(quantityType: type, quantitySamplePredicate: pred, options: options) { _, s, _ in cont.resume(returning: s) }
            store.execute(q)
        }
    }
    private func sum(_ id: HKQuantityTypeIdentifier, _ unit: HKUnit, since: Date) async -> Double {
        await stats(id, since: since, options: .cumulativeSum)?.sumQuantity()?.doubleValue(for: unit) ?? 0
    }
    private func average(_ id: HKQuantityTypeIdentifier, _ unit: HKUnit, since: Date) async -> Double {
        await stats(id, since: since, options: .discreteAverage)?.averageQuantity()?.doubleValue(for: unit) ?? 0
    }

    // MARK: - Write back

    func saveLifting(_ w: Workout, bodyKg: Double) async {
        // Rough energy: ~5 MET for resistance training.
        let kcal = 5.0 * (bodyKg > 0 ? bodyKg : 70) * Double(w.durationSec) / 3600
        await saveWorkout(.traditionalStrengthTraining, start: w.startedAt, end: w.endedAt, kcal: kcal, km: 0,
                          metadata: [HKMetadataKeyExternalUUID: "truesbl-" + w.id, "TrueSBLName": w.name])
    }

    func saveCardio(_ c: CardioEntry) async {
        guard c.healthId == nil else { return }   // came from Health; don't echo it back
        await saveWorkout(Self.activityType(for: c.type), start: c.startedAt, end: c.startedAt.addingTimeInterval(Double(c.durationSec)),
                          kcal: c.kcal, km: c.km, metadata: [HKMetadataKeyExternalUUID: "truesbl-" + c.id])
    }

    func saveBodyMass(_ kg: Double, at date: Date) async {
        guard let t = HKObjectType.quantityType(forIdentifier: .bodyMass) else { return }
        let s = HKQuantitySample(type: t, quantity: HKQuantity(unit: .gramUnit(with: .kilo), doubleValue: kg), start: date, end: date)
        try? await store.save(s)
    }

    private func saveWorkout(_ type: HKWorkoutActivityType, start: Date, end: Date, kcal: Double, km: Double, metadata: [String: Any]) async {
        let config = HKWorkoutConfiguration()
        config.activityType = type
        let builder = HKWorkoutBuilder(healthStore: store, configuration: config, device: .local())
        do {
            try await builder.beginCollection(at: start)
            var samples: [HKSample] = []
            if kcal > 0, let t = HKObjectType.quantityType(forIdentifier: .activeEnergyBurned) {
                samples.append(HKQuantitySample(type: t, quantity: HKQuantity(unit: .kilocalorie(), doubleValue: kcal), start: start, end: end))
            }
            if km > 0, let t = HKObjectType.quantityType(forIdentifier: type == .cycling ? .distanceCycling : .distanceWalkingRunning) {
                samples.append(HKQuantitySample(type: t, quantity: HKQuantity(unit: .meterUnit(with: .kilo), doubleValue: km), start: start, end: end))
            }
            if !samples.isEmpty { try await builder.addSamples(samples) }
            try await builder.addMetadata(metadata)
            try await builder.endCollection(at: end)
            _ = try await builder.finishWorkout()
        } catch {
            lastError = "Could not save to Apple Health: \(error.localizedDescription)"
        }
    }

    // MARK: - Mapping

    static func cardioType(for t: HKWorkoutActivityType) -> String? {
        switch t {
        case .running: return "run"
        case .walking, .hiking: return "walk"
        case .cycling, .handCycling: return "cycle"
        case .swimming: return "swim"
        case .rowing: return "row"
        case .elliptical: return "elliptical"
        case .stairClimbing, .stairs, .stepTraining: return "stairs"
        case .highIntensityIntervalTraining, .mixedCardio, .crossTraining: return "hiit"
        case .jumpRope: return "skip"
        case .cricket, .soccer, .basketball, .tennis, .badminton, .tableTennis, .volleyball, .americanFootball, .rugby, .hockey, .squash:
            return "sport"
        case .traditionalStrengthTraining, .functionalStrengthTraining, .coreTraining: return nil
        default: return "other"
        }
    }
    static func activityType(for cardio: String) -> HKWorkoutActivityType {
        switch cardio {
        case "run": return .running
        case "walk": return .walking
        case "cycle": return .cycling
        case "swim": return .swimming
        case "row": return .rowing
        case "elliptical": return .elliptical
        case "stairs": return .stairClimbing
        case "hiit": return .highIntensityIntervalTraining
        case "skip": return .jumpRope
        case "sport": return .cricket
        default: return .other
        }
    }
}
