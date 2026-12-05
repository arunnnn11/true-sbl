import Foundation

enum WeightUnit: String, Codable, CaseIterable, Identifiable { case kg, lb; var id: String { rawValue } }
enum DistUnit: String, Codable, CaseIterable, Identifiable { case km, mi; var id: String { rawValue } }

struct Exercise: Codable, Identifiable, Hashable {
    var id: String
    var name: String
    var muscle: String
    var equip: String
    var sbl: Bool
    var cue: String
    var custom: Bool = false
}

struct RoutineItem: Codable, Identifiable, Hashable {
    var id: String = Logic.uid()
    var exId: String
    var sets: Int
    var reps: String
    var rest: Int
}

struct Routine: Codable, Identifiable, Hashable {
    var id: String
    var name: String
    var note: String
    var exercises: [RoutineItem]
    var builtin: Bool = false
}

// MARK: live workout

/// Pausable stopwatch: elapsed = (pausedAt ?? now) - startedAt - pausedSec.
struct Clock: Codable, Hashable {
    var startedAt: Date
    var pausedAt: Date? = nil
    var pausedSec: Double = 0
    var isPaused: Bool { pausedAt != nil }
    func elapsed(_ now: Date = Date()) -> Double {
        max(0, (pausedAt ?? now).timeIntervalSince(startedAt) - pausedSec)
    }
    mutating func pause(_ now: Date = Date()) { if pausedAt == nil { pausedAt = now } }
    mutating func resume(_ now: Date = Date()) {
        if let p = pausedAt { pausedSec += max(0, now.timeIntervalSince(p)); pausedAt = nil }
    }
}

/// Countdown rest timer that respects pause.
struct RestTimer: Codable, Hashable {
    var endsAt: Date
    var total: Double
    var pausedLeft: Double? = nil
    func left(_ now: Date = Date()) -> Double { pausedLeft.map { max(0, $0) } ?? max(0, endsAt.timeIntervalSince(now)) }
    mutating func pause(_ now: Date = Date()) { if pausedLeft == nil { pausedLeft = left(now) } }
    mutating func resume(_ now: Date = Date()) {
        if let l = pausedLeft { endsAt = now.addingTimeInterval(l); pausedLeft = nil }
    }
}

struct SetEntry: Codable, Identifiable, Hashable {
    var id: String = Logic.uid()
    var weight: Double? = nil      // kg
    var reps: Int? = nil
    var rir: Int? = nil
    var isWarmup = false
    var done = false
    var prevReps: Int? = nil
    var prevWeight: Double? = nil
}

struct ActiveExercise: Codable, Identifiable, Hashable {
    var id: String = Logic.uid()
    var exId: String
    var notes: String = ""
    var target: String = ""
    var restSec: Int
    var sets: [SetEntry]
}

struct ActiveWorkout: Codable, Hashable {
    var id: String = Logic.uid()
    var name: String
    var routineId: String?
    var clock: Clock
    var rest: RestTimer? = nil
    var exercises: [ActiveExercise] = []
}

// MARK: history

struct LoggedSet: Codable, Hashable {
    var weight: Double
    var reps: Int
    var rir: Int?
    var isWarmup: Bool
}

struct LoggedExercise: Codable, Hashable {
    var exId: String
    var notes: String
    var sets: [LoggedSet]
}

struct Workout: Codable, Identifiable, Hashable {
    var id: String
    var name: String
    var routineId: String?
    var startedAt: Date
    var endedAt: Date
    var durationSec: Int
    var exercises: [LoggedExercise]
    var prs: Int = 0
}

struct CardioEntry: Codable, Identifiable, Hashable {
    var id: String = Logic.uid()
    var type: String = "run"
    var startedAt: Date = Date().addingTimeInterval(-1800)
    var durationSec: Int = 1800
    var km: Double = 0
    var kcal: Double = 0
    var kcalAuto: Bool = true
    var hr: Int? = nil
    var notes: String = ""
    /// Set when the session was imported from Apple Health.
    var healthId: String? = nil
}

struct CardioActive: Codable, Hashable {
    var type: String
    var clock: Clock
}

// MARK: food

enum Meal: String, Codable, CaseIterable, Identifiable {
    case breakfast, lunch, snacks, dinner
    var id: String { rawValue }
    var label: String { rawValue.capitalized }
    static func forNow(_ d: Date = Date()) -> Meal {
        let h = Calendar.current.component(.hour, from: d)
        return h < 11 ? .breakfast : h < 16 ? .lunch : h < 19 ? .snacks : .dinner
    }
}

struct FoodItem: Codable, Identifiable, Hashable {
    var id: String = Logic.uid()
    var name: String
    var portion: String = ""
    var grams: Double = 0
    var kcal: Double = 0
    var protein: Double = 0
    var carbs: Double = 0
    var fat: Double = 0
    var fiber: Double = 0
    var note: String = ""
    var confidence: Double? = nil
    var mult: Double = 1
}

struct FoodEntry: Codable, Identifiable, Hashable {
    var id: String = Logic.uid()
    var day: String
    var meal: Meal
    var t: Date = Date()
    var title: String = ""
    var items: [FoodItem] = []
    var notes: String = ""
    var assumptions: [String] = []
    var source: String = "manual"   // ai | quick | manual
}

struct BodyWeight: Codable, Identifiable, Hashable {
    var id: String = Logic.uid()
    var t: Date
    var kg: Double
    var healthId: String? = nil
}

// MARK: settings + state

struct Profile: Codable, Hashable {
    var sex = "male"
    var age = 22
    var cm = 175.0
    var activity = "moderate"
    var goal = "recomp"   // cut | recomp | bulk
}

struct Targets: Codable, Hashable {
    var kcal = 2200.0
    var protein = 140.0
    var carbs = 250.0
    var fat = 70.0
}

struct Settings: Codable, Hashable {
    var unit: WeightUnit = .kg
    var dist: DistUnit = .km
    var restSec = 150
    var bodyKg = 70.0
    var region = "any"
    var style = "home"
    var sblOnly = false
    var liveActivity = true
    var restAlerts = true
    var healthEnabled = false
    var healthWrite = true
    var healthLastSync: Date? = nil
    var targets = Targets()
    var profile = Profile()

    init() {}
    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        let d = Settings()
        unit = (try? c.decode(WeightUnit.self, forKey: .unit)) ?? d.unit
        dist = (try? c.decode(DistUnit.self, forKey: .dist)) ?? d.dist
        restSec = (try? c.decode(Int.self, forKey: .restSec)) ?? d.restSec
        bodyKg = (try? c.decode(Double.self, forKey: .bodyKg)) ?? d.bodyKg
        region = (try? c.decode(String.self, forKey: .region)) ?? d.region
        style = (try? c.decode(String.self, forKey: .style)) ?? d.style
        sblOnly = (try? c.decode(Bool.self, forKey: .sblOnly)) ?? d.sblOnly
        liveActivity = (try? c.decode(Bool.self, forKey: .liveActivity)) ?? d.liveActivity
        restAlerts = (try? c.decode(Bool.self, forKey: .restAlerts)) ?? d.restAlerts
        healthEnabled = (try? c.decode(Bool.self, forKey: .healthEnabled)) ?? d.healthEnabled
        healthWrite = (try? c.decode(Bool.self, forKey: .healthWrite)) ?? d.healthWrite
        healthLastSync = try? c.decodeIfPresent(Date.self, forKey: .healthLastSync)
        targets = (try? c.decode(Targets.self, forKey: .targets)) ?? d.targets
        profile = (try? c.decode(Profile.self, forKey: .profile)) ?? d.profile
    }
}

struct AppState: Codable {
    var v = 1
    var settings = Settings()
    var routines: [Routine] = Library.routines
    var customExercises: [Exercise] = []
    var active: ActiveWorkout? = nil
    var cardioActive: CardioActive? = nil
    var weights: [BodyWeight] = []
    var workouts: [Workout] = []
    var cardio: [CardioEntry] = []
    var foods: [FoodEntry] = []

    init() {}
    /// Tolerant decoding: a damaged or older file never crashes the app.
    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        let d = AppState()
        v = (try? c.decode(Int.self, forKey: .v)) ?? d.v
        settings = (try? c.decode(Settings.self, forKey: .settings)) ?? d.settings
        routines = (try? c.decode([Routine].self, forKey: .routines)) ?? d.routines
        customExercises = (try? c.decode([Exercise].self, forKey: .customExercises)) ?? []
        active = try? c.decodeIfPresent(ActiveWorkout.self, forKey: .active)
        cardioActive = try? c.decodeIfPresent(CardioActive.self, forKey: .cardioActive)
        weights = (try? c.decode([BodyWeight].self, forKey: .weights)) ?? []
        workouts = (try? c.decode([Workout].self, forKey: .workouts)) ?? []
        cardio = (try? c.decode([CardioEntry].self, forKey: .cardio)) ?? []
        foods = (try? c.decode([FoodEntry].self, forKey: .foods)) ?? []
    }
}
