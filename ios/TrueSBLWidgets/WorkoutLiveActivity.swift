import ActivityKit
import AppIntents
import SwiftUI
import WidgetKit

@main
struct TrueSBLWidgetsBundle: WidgetBundle {
    var body: some Widget {
        WorkoutLiveActivity()
    }
}

struct WorkoutLiveActivity: Widget {
    var body: some WidgetConfiguration {
        ActivityConfiguration(for: WorkoutActivityAttributes.self) { context in
            LockScreenWorkoutView(state: context.state)
                .activityBackgroundTint(Color.black.opacity(0.94))
                .activitySystemActionForegroundColor(.white)
        } dynamicIsland: { context in
            let s = context.state
            return DynamicIsland {
                DynamicIslandExpandedRegion(.leading) {
                    HStack(spacing: 6) {
                        BrandMark(size: 18, ink: .white, accent: Color(hex: s.accentHex))
                        Text("True SBL").font(.caption.weight(.semibold)).foregroundStyle(.secondary)
                    }
                    .padding(.leading, 4)
                }
                DynamicIslandExpandedRegion(.trailing) {
                    ElapsedText(state: s)
                        .font(.callout.weight(.semibold).monospacedDigit())
                        .frame(maxWidth: 90, alignment: .trailing)
                        .padding(.trailing, 4)
                }
                DynamicIslandExpandedRegion(.center) {
                    VStack(spacing: 2) {
                        Text(s.exerciseName).font(.system(.headline, design: .serif)).lineLimit(1)
                        SetLine(state: s).font(.caption).foregroundStyle(.secondary)
                    }
                }
                DynamicIslandExpandedRegion(.bottom) {
                    HStack(alignment: .center) {
                        VStack(alignment: .leading, spacing: 2) {
                            LoadText(state: s).font(.title2.weight(.semibold).monospacedDigit())
                            RestLine(state: s)
                        }
                        Spacer()
                        Button(intent: TogglePauseIntent()) {
                            Image(systemName: s.isPaused ? "play.fill" : "pause.fill")
                                .font(.headline)
                                .frame(width: 44, height: 44)
                                .background(Circle().fill(Color.white.opacity(0.15)))
                        }
                        .buttonStyle(.plain)
                        CheckButton(state: s, size: 44)
                    }
                    .padding(.horizontal, 4)
                }
            } compactLeading: {
                HStack(spacing: 4) {
                    BrandMark(size: 16, ink: .white, accent: Color(hex: s.accentHex))
                    if !s.allDone { Text("\(s.setNumber)/\(s.setCount)").font(.caption2.weight(.bold).monospacedDigit()) }
                }
            } compactTrailing: {
                CompactTimer(state: s)
            } minimal: {
                if let rest = s.restEndsAt, rest > Date(), !s.isPaused {
                    Text(timerInterval: Date()...rest, countsDown: true, showsHours: false)
                        .font(.caption2.monospacedDigit())
                        .foregroundStyle(Color(hex: s.accentHex))
                        .frame(maxWidth: 36)
                } else {
                    BrandMark(size: 18, ink: .white, accent: Color(hex: s.accentHex))
                }
            }
            .keylineTint(Color(hex: context.state.accentHex))
        }
    }
}

// MARK: - Lock screen card (modelled on the classic workout-tracker layout, True SBL branding)

struct LockScreenWorkoutView: View {
    let state: WorkoutActivityAttributes.ContentState

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            HStack(spacing: 8) {
                BrandMark(size: 20, ink: .white, accent: Color(hex: state.accentHex))
                Text(state.isPaused ? "Paused" : "Workout").font(.subheadline).foregroundStyle(.white.opacity(0.55))
                Spacer()
                ElapsedText(state: state)
                    .font(.subheadline.weight(.medium).monospacedDigit())
                    .foregroundStyle(.white)
                    .multilineTextAlignment(.trailing)
                    .frame(maxWidth: 120, alignment: .trailing)
            }
            HStack(spacing: 14) {
                ZStack {
                    Circle().fill(Color.white.opacity(0.06))
                    Circle().stroke(Color(hex: state.accentHex).opacity(0.7), lineWidth: 1)
                    Text(state.exerciseInitial).font(.system(size: 22, weight: .medium, design: .serif)).foregroundStyle(.white)
                }
                .frame(width: 54, height: 54)
                VStack(alignment: .leading, spacing: 2) {
                    Text(state.exerciseName).font(.system(.title3, design: .serif).weight(.semibold)).foregroundStyle(.white).lineLimit(1)
                    SetLine(state: state).font(.subheadline).foregroundStyle(.white.opacity(0.55))
                }
            }
            HStack(alignment: .center) {
                VStack(alignment: .leading, spacing: 2) {
                    LoadText(state: state)
                        .font(.system(size: 30, weight: .medium))
                        .foregroundStyle(.white)
                        .minimumScaleFactor(0.6)
                        .lineLimit(1)
                    RestLine(state: state)
                }
                Spacer()
                CheckButton(state: state, size: 52)
            }
        }
        .padding(16)
    }
}

struct ElapsedText: View {
    let state: WorkoutActivityAttributes.ContentState
    var body: some View {
        if state.isPaused {
            Text(Duration.seconds(state.pausedElapsed).formatted(.time(pattern: state.pausedElapsed >= 3600 ? .hourMinuteSecond : .minuteSecond)))
        } else {
            Text(state.timerStart, style: .timer)
        }
    }
}

struct SetLine: View {
    let state: WorkoutActivityAttributes.ContentState
    var body: some View {
        if state.allDone {
            Text(state.setsTotal == 0 ? "Open the app to add exercises" : "\(state.setsDone) sets locked in. Finish in the app.")
        } else {
            Text((state.isWarmup ? "Warm-up " : "") + "Set \(state.setNumber) of \(state.setCount)")
        }
    }
}

struct LoadText: View {
    let state: WorkoutActivityAttributes.ContentState
    var body: some View {
        if state.allDone {
            Text("It's never over")
        } else if state.weightText.isEmpty {
            Text(state.reps > 0 ? "\(state.reps) reps" : "Log reps")
        } else {
            Text("\(state.weightText) x \(state.reps) reps")
        }
    }
}

struct RestLine: View {
    let state: WorkoutActivityAttributes.ContentState
    var body: some View {
        if let rest = state.restEndsAt, rest > Date(), !state.isPaused {
            HStack(spacing: 4) {
                Image(systemName: "timer")
                Text("Rest")
                Text(timerInterval: Date()...rest, countsDown: true, showsHours: false).monospacedDigit()
            }
            .font(.caption.weight(.semibold))
            .foregroundStyle(Color(hex: state.accentHex))
        }
    }
}

struct CheckButton: View {
    let state: WorkoutActivityAttributes.ContentState
    let size: CGFloat
    var body: some View {
        if state.allDone {
            Image(systemName: "flag.checkered")
                .font(.system(size: size * 0.4, weight: .bold))
                .foregroundStyle(.white)
                .frame(width: size, height: size)
                .background(RoundedRectangle(cornerRadius: size * 0.26).fill(Color.white.opacity(0.18)))
        } else {
            Button(intent: CompleteSetIntent(setId: state.setId)) {
                Image(systemName: "checkmark")
                    .font(.system(size: size * 0.42, weight: .bold))
                    .foregroundStyle(Color(hex: state.accentInkHex))
                    .frame(width: size, height: size)
                    .background(RoundedRectangle(cornerRadius: size * 0.26).fill(Color(hex: state.accentHex)))
            }
            .buttonStyle(.plain)
            .accessibilityLabel("Complete set \(state.setNumber)")
        }
    }
}

struct CompactTimer: View {
    let state: WorkoutActivityAttributes.ContentState
    var body: some View {
        Group {
            if let rest = state.restEndsAt, rest > Date(), !state.isPaused {
                Text(timerInterval: Date()...rest, countsDown: true, showsHours: false).foregroundStyle(Color(hex: state.accentHex))
            } else {
                ElapsedText(state: state)
            }
        }
        .font(.caption2.weight(.semibold).monospacedDigit())
        .frame(maxWidth: 46)
    }
}
