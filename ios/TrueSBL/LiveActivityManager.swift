import ActivityKit
import Foundation

/// Starts, updates and ends the workout Live Activity (lock screen + Dynamic Island).
@MainActor
final class LiveActivityManager {
    static let shared = LiveActivityManager()
    private init() {}

    private var current: Activity<WorkoutActivityAttributes>? {
        Activity<WorkoutActivityAttributes>.activities.first
    }

    var isAvailable: Bool { ActivityAuthorizationInfo().areActivitiesEnabled }

    func upsert(workoutName: String, state: WorkoutActivityAttributes.ContentState) {
        let content = ActivityContent(state: state, staleDate: nil, relevanceScore: 100)
        if let activity = current {
            Task { await activity.update(content) }
        } else {
            request(workoutName: workoutName, content: content)
        }
    }

    private func request(workoutName: String, content: ActivityContent<WorkoutActivityAttributes.ContentState>) {
        guard isAvailable else { return }
        do {
            _ = try Activity.request(attributes: WorkoutActivityAttributes(workoutName: workoutName), content: content, pushType: nil)
        } catch {
            // Live Activities can be off in Settings or unsupported; the app works without them.
        }
    }

    func updateNow(_ state: WorkoutActivityAttributes.ContentState) async {
        let content = ActivityContent(state: state, staleDate: nil, relevanceScore: 100)
        for activity in Activity<WorkoutActivityAttributes>.activities { await activity.update(content) }
    }

    func endNow() async {
        for activity in Activity<WorkoutActivityAttributes>.activities { await activity.end(nil, dismissalPolicy: .immediate) }
    }

    func end() {
        for activity in Activity<WorkoutActivityAttributes>.activities {
            Task { await activity.end(nil, dismissalPolicy: .immediate) }
        }
    }
}
