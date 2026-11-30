import ActivityKit
import SwiftUI
import WidgetKit

struct TinyRestTimerAttributes: ActivityAttributes {
    struct ContentState: Codable, Hashable {
        var startTime: Date
        var isPaused: Bool
        var pausedElapsed: TimeInterval
        // Shown above the clock ("napping", "sleeping", "nursing left", ...).
        var label: String?
    }

    var timerType: String
}

struct WidgetLiveActivity: Widget {
    var body: some WidgetConfiguration {
        ActivityConfiguration(for: TinyRestTimerAttributes.self) { context in
            ZStack {
                GeometryReader { geometry in
                    // Fill without stretching; keep the clouds along the bottom.
                    Image("bg-widget")
                        .resizable()
                        .scaledToFill()
                        .frame(
                            width: geometry.size.width,
                            height: geometry.size.height,
                            alignment: .bottom
                        )
                        .clipped()
                }

                // Like the Home panel: what is running above, the clock in the middle.
                VStack(spacing: 4) {
                    TimerKindText(label: activityLabel(context))

                    TimerClock(
                        start: context.state.startTime,
                        pausedElapsed: context.state.isPaused ? context.state.pausedElapsed : nil,
                        digitSize: 48
                    )
                }
                .frame(maxWidth: .infinity, maxHeight: .infinity)
                .padding(.horizontal, 16)
                .offset(y: -6)
            }
            // iOS caps Lock Screen Live Activities at roughly 160 points.
            .frame(maxWidth: .infinity, minHeight: 140)
            .clipped()
            // Navy of the paper sky, for any edge the image doesn't cover.
            .activityBackgroundTint(
                Color(red: 0.075, green: 0.204, blue: 0.341)
            )
            .activitySystemActionForegroundColor(.white)
            .widgetURL(URL(string: "tinyrest://"))
        } dynamicIsland: { context in
            DynamicIsland {
                DynamicIslandExpandedRegion(.leading) {
                    Label("TinyRest", systemImage: "moon.stars.fill")
                        .font(.caption.weight(.semibold))
                }
                DynamicIslandExpandedRegion(.bottom) {
                    VStack(spacing: 3) {
                        TimerKindText(label: activityLabel(context), size: 14)
                        TimerClock(
                            start: context.state.startTime,
                            pausedElapsed: context.state.isPaused ? context.state.pausedElapsed : nil,
                            digitSize: 32
                        )
                    }
                }
            } compactLeading: {
                Image(systemName: "moon.stars.fill")
                    .foregroundStyle(Color(red: 0.55, green: 0.76, blue: 0.86))
            } compactTrailing: {
                TimerClock(
                    start: context.state.startTime,
                    pausedElapsed: context.state.isPaused ? context.state.pausedElapsed : nil,
                    digitSize: 15
                )
                .frame(maxWidth: 64)
            } minimal: {
                Image(systemName: "moon.stars.fill")
                    .foregroundStyle(Color(red: 0.55, green: 0.76, blue: 0.86))
            }
            .widgetURL(URL(string: "tinyrest://"))
            .keylineTint(Color(red: 0.55, green: 0.76, blue: 0.86))
        }
        .contentMarginsDisabled()
    }
}

private func activityLabel(_ context: ActivityViewContext<TinyRestTimerAttributes>) -> String {
    context.state.label ?? timerKindFallbackLabel(context.attributes.timerType)
}

/** For a timer started by an older app build that didn't send a label. */
func timerKindFallbackLabel(_ type: String) -> String {
    switch type {
    case "nursing_left":
        return "nursing left"
    case "nursing_right":
        return "nursing right"
    case "bottle":
        return "bottle feeding"
    case "sleeping":
        return "napping"
    default:
        return type.replacingOccurrences(of: "_", with: " ")
    }
}

/** The small label above the clock, as on the Home panel. */
struct TimerKindText: View {
    let label: String
    var size: CGFloat = 18

    var body: some View {
        Text(label.lowercased())
            .font(.system(size: size, weight: .regular))
            .foregroundStyle(.white)
            .lineLimit(1)
    }
}

/**
 * The running (or paused) clock in the app's font: the system font with even
 * digits. (No HOURS / MIN / SEC row: iOS's live timer drops the hours under an
 * hour, so labels can't stay under the right numbers.)
 */
struct TimerClock: View {
    let start: Date?
    /// Set when paused: the frozen elapsed time.
    let pausedElapsed: TimeInterval?
    let digitSize: CGFloat

    var body: some View {
        Group {
            if let pausedElapsed {
                Text(formatClock(pausedElapsed))
            } else if let start {
                Text(timerInterval: start...Date.distantFuture, countsDown: false, showsHours: true)
            } else {
                Text("0:00")
            }
        }
        .font(.system(size: digitSize, weight: .regular))
        .monospacedDigit()
        .tracking(digitSize * 0.05)
        .foregroundStyle(.white)
        .multilineTextAlignment(.center)
        .frame(maxWidth: .infinity, alignment: .center)
        .lineLimit(1)
        .minimumScaleFactor(0.6)
    }
}

/// M:SS under an hour, H:MM:SS after: the same shape the running clock shows.
func formatClock(_ interval: TimeInterval) -> String {
    let total = max(0, Int(interval.rounded(.down)))
    let hours = total / 3600
    let minutes = (total % 3600) / 60
    let seconds = total % 60
    return hours > 0
        ? String(format: "%d:%02d:%02d", hours, minutes, seconds)
        : String(format: "%d:%02d", minutes, seconds)
}

#Preview("Running", as: .content, using: TinyRestTimerAttributes(timerType: "sleeping")) {
    WidgetLiveActivity()
} contentStates: {
    TinyRestTimerAttributes.ContentState(
        startTime: Date().addingTimeInterval(-3725),
        isPaused: false,
        pausedElapsed: 0,
        label: "napping"
    )
    TinyRestTimerAttributes.ContentState(
        startTime: Date().addingTimeInterval(-3725),
        isPaused: true,
        pausedElapsed: 3725,
        label: "napping"
    )
}
