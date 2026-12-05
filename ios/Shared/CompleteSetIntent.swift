import AppIntents
import Foundation

/// The check button on the Live Activity. A LiveActivityIntent runs inside the app's process
/// (the system wakes the app in the background if needed), so it can update the workout directly.
/// This file is compiled into both targets; only the app target contains the store, so the body is
/// excluded from the widget extension with the WIDGET_EXTENSION compilation condition.
struct CompleteSetIntent: LiveActivityIntent {
    static var title: LocalizedStringResource = "Complete set"
    static var description = IntentDescription("Ticks the current set of your True SBL workout and starts the rest timer.")
    static var openAppWhenRun: Bool = false

    @Parameter(title: "Set id")
    var setId: String

    init() { self.setId = "" }
    init(setId: String) { self.setId = setId }

    func perform() async throws -> some IntentResult {
        #if !WIDGET_EXTENSION
        await AppStore.shared.completeSetFromLiveActivity(setId: setId)
        await AppStore.shared.flushLiveActivity()
        #endif
        return .result()
    }
}

/// Pause / resume from the Dynamic Island.
struct TogglePauseIntent: LiveActivityIntent {
    static var title: LocalizedStringResource = "Pause or resume workout"
    static var openAppWhenRun: Bool = false

    init() {}

    func perform() async throws -> some IntentResult {
        #if !WIDGET_EXTENSION
        await AppStore.shared.togglePause()
        await AppStore.shared.flushLiveActivity()
        #endif
        return .result()
    }
}
