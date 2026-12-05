import ActivityKit
import Foundation

/// The lock-screen / Dynamic Island workout card. Compiled into the app and the widget extension.
struct WorkoutActivityAttributes: ActivityAttributes {
    struct ContentState: Codable, Hashable {
        /// Id of the set the check button completes. Empty when every set is done.
        var setId: String
        var exerciseName: String
        var exerciseInitial: String
        var setNumber: Int
        var setCount: Int
        var isWarmup: Bool
        /// Already formatted, e.g. "45 kg" or "100 lb". Empty for bodyweight.
        var weightText: String
        var reps: Int
        /// Workout start shifted by paused time, so `Text(timerStart, style: .timer)` shows elapsed time.
        var timerStart: Date
        var isPaused: Bool
        /// Elapsed seconds, shown as static text while paused.
        var pausedElapsed: Double
        var restEndsAt: Date?
        var setsDone: Int
        var setsTotal: Int
        var allDone: Bool
        /// Theme accent and the text colour that sits on it (the widget cannot read the app's settings).
        var accentHex: UInt32
        var accentInkHex: UInt32
    }

    var workoutName: String
}
