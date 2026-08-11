import WidgetKit
import SwiftUI

struct GoalEntry: TimelineEntry {
  let date: Date
  let snapshot: WidgetShared.Snapshot
}

struct GoalTimelineProvider: TimelineProvider {
  func placeholder(in context: Context) -> GoalEntry {
    GoalEntry(
      date: Date(),
      snapshot: WidgetShared.Snapshot(
        date: "Today",
        goals: (1...6).map {
          WidgetShared.GoalItem(id: "\($0)", text: "Goal \($0)", status: $0 <= 2 ? "done" : "pending")
        },
        updatedAt: "",
        revision: 0
      )
    )
  }

  func getSnapshot(in context: Context, completion: @escaping (GoalEntry) -> Void) {
    completion(GoalEntry(date: Date(), snapshot: WidgetShared.loadSnapshot()))
  }

  func getTimeline(in context: Context, completion: @escaping (Timeline<GoalEntry>) -> Void) {
    let entry = GoalEntry(date: Date(), snapshot: WidgetShared.loadSnapshot())
    let next = Calendar.current.date(byAdding: .hour, value: 1, to: Date()) ?? Date().addingTimeInterval(3600)
    completion(Timeline(entries: [entry], policy: .after(next)))
  }
}

struct GoalTodayWidget: Widget {
  static let kind = "GoalTodayWidget"

  var body: some WidgetConfiguration {
    StaticConfiguration(kind: Self.kind, provider: GoalTimelineProvider()) { entry in
      GoalWidgetView(entry: entry)
        .containerBackground(for: .widget) {
          Color("$widgetBackground")
        }
    }
    .configurationDisplayName("Today's Goals")
    .description("See and check off today's six goals. Intent only — notebook proof still wins.")
    .supportedFamilies([
      .systemMedium,
      .systemLarge,
      .accessoryRectangular,
      .accessoryCircular,
    ])
  }
}

struct GoalWidgetView: View {
  @Environment(\.widgetFamily) private var family
  var entry: GoalEntry

  var body: some View {
    switch family {
    case .accessoryCircular:
      CircularLockView(snapshot: entry.snapshot)
    case .accessoryRectangular:
      RectangularLockView(snapshot: entry.snapshot)
    case .systemLarge:
      HomeListView(snapshot: entry.snapshot, compact: false)
    default:
      HomeListView(snapshot: entry.snapshot, compact: true)
    }
  }
}

// MARK: - Design bits

struct Hairline: View {
  var body: some View {
    Rectangle()
      .fill(Color("line").opacity(0.85))
      .frame(height: 1)
  }
}

struct ProgressTrack: View {
  let done: Int
  let total: Int

  private var progress: CGFloat {
    guard total > 0 else { return 0 }
    return CGFloat(done) / CGFloat(total)
  }

  var body: some View {
    GeometryReader { geo in
      ZStack(alignment: .leading) {
        Capsule()
          .fill(Color("line").opacity(0.45))
        Capsule()
          .fill(Color("done"))
          .frame(width: max(4, geo.size.width * progress))
      }
    }
    .frame(height: 3)
  }
}

struct AccentTick: View {
  var body: some View {
    RoundedRectangle(cornerRadius: 1, style: .continuous)
      .fill(Color("$accent"))
      .frame(width: 3, height: 12)
  }
}

// MARK: - Home

struct HomeListView: View {
  let snapshot: WidgetShared.Snapshot
  /// Medium: tighter type so all 6 rows fit. Large: slightly airier.
  let compact: Bool

  private var titleSize: CGFloat { compact ? 13 : 15 }
  private var metaSize: CGFloat { compact ? 11 : 12 }
  private var rowFont: CGFloat { compact ? 11.5 : 13 }
  private var rowSpacing: CGFloat { compact ? 1 : 3 }
  private var sectionSpacing: CGFloat { compact ? 5 : 8 }
  private var total: Int { max(snapshot.totalCount, 6) }

  var body: some View {
    VStack(alignment: .leading, spacing: sectionSpacing) {
      // Header
      HStack(alignment: .center, spacing: 8) {
        AccentTick()
        Text("Today")
          .font(.system(size: titleSize, weight: .semibold, design: .rounded))
          .foregroundStyle(Color("ink"))
        Spacer(minLength: 6)
        Text("\(snapshot.doneCount)/\(total)")
          .font(.system(size: metaSize, weight: .semibold, design: .rounded))
          .foregroundStyle(Color("inkMuted"))
          .monospacedDigit()
      }

      ProgressTrack(done: snapshot.doneCount, total: total)

      Hairline()

      if snapshot.goals.isEmpty {
        Spacer(minLength: 0)
        VStack(alignment: .leading, spacing: 4) {
          Text("No plan for today")
            .font(.system(size: compact ? 12 : 14, weight: .medium, design: .rounded))
            .foregroundStyle(Color("inkMuted"))
          Text("Open the app to sync today’s goals")
            .font(.system(size: compact ? 10 : 12, weight: .regular, design: .rounded))
            .foregroundStyle(Color("inkMuted"))
        }
        Spacer(minLength: 0)
      } else {
        // Always render up to 6 — product day plan size.
        let rows = Array(snapshot.goals.prefix(6))
        VStack(alignment: .leading, spacing: rowSpacing) {
          ForEach(Array(rows.enumerated()), id: \.element.id) { index, goal in
            GoalRow(goal: goal, fontSize: rowFont, compact: compact)
            if index < rows.count - 1 {
              Hairline()
                .opacity(0.55)
                .padding(.leading, compact ? 18 : 22)
            }
          }
        }

        if !compact {
          Spacer(minLength: 0)
          HStack(spacing: 6) {
            Capsule()
              .fill(Color("line"))
              .frame(width: 16, height: 2)
            Text("Intent · proof photo still counts")
              .font(.system(size: 10, weight: .medium, design: .rounded))
              .foregroundStyle(Color("inkMuted"))
          }
        }
      }
    }
    .padding(.horizontal, compact ? 2 : 4)
    .padding(.vertical, compact ? 0 : 2)
    .widgetURL(WidgetShared.openURL)
  }
}

struct GoalRow: View {
  let goal: WidgetShared.GoalItem
  let fontSize: CGFloat
  let compact: Bool

  private var iconSize: CGFloat { compact ? 12 : 14 }

  var body: some View {
    Group {
      if goal.isMissed {
        rowContent(
          icon: "xmark.circle.fill",
          iconColor: Color.red.opacity(0.75),
          textColor: Color("inkMuted"),
          weight: .regular,
          strike: false
        )
      } else {
        Button(intent: ToggleGoalIntent(goalId: goal.id)) {
          rowContent(
            icon: goal.isDone ? "checkmark.circle.fill" : "circle",
            iconColor: goal.isDone ? Color("done") : Color("inkMuted"),
            textColor: goal.isDone ? Color("inkMuted") : Color("ink"),
            weight: goal.isDone ? .medium : .regular,
            strike: goal.isDone
          )
        }
        .buttonStyle(.plain)
      }
    }
  }

  @ViewBuilder
  private func rowContent(
    icon: String,
    iconColor: Color,
    textColor: Color,
    weight: Font.Weight,
    strike: Bool
  ) -> some View {
    HStack(spacing: compact ? 6 : 8) {
      Image(systemName: icon)
        .font(.system(size: iconSize, weight: .semibold))
        .foregroundStyle(iconColor)
        .frame(width: compact ? 14 : 16, alignment: .center)
      Text(goal.text)
        .font(.system(size: fontSize, weight: weight, design: .rounded))
        .foregroundStyle(textColor)
        .strikethrough(strike, color: Color("inkMuted"))
        .lineLimit(1)
        .minimumScaleFactor(0.85)
        .multilineTextAlignment(.leading)
      Spacer(minLength: 0)
    }
    .padding(.vertical, compact ? 1 : 2)
    .contentShape(Rectangle())
  }
}

// MARK: - Lock Screen

struct CircularLockView: View {
  let snapshot: WidgetShared.Snapshot

  private var progress: Double {
    let total = max(snapshot.totalCount, 1)
    return Double(snapshot.doneCount) / Double(total)
  }

  var body: some View {
    ZStack {
      Gauge(value: progress) {
        Text("Goals")
      } currentValueLabel: {
        Text("\(snapshot.doneCount)")
          .font(.system(size: 18, weight: .bold, design: .rounded))
      } minimumValueLabel: {
        Text("")
      } maximumValueLabel: {
        Text("")
      }
      .gaugeStyle(.accessoryCircularCapacity)
    }
    .widgetURL(WidgetShared.openURL)
  }
}

struct RectangularLockView: View {
  let snapshot: WidgetShared.Snapshot
  private var total: Int { max(snapshot.totalCount, 6) }

  var body: some View {
    VStack(alignment: .leading, spacing: 3) {
      HStack(spacing: 5) {
        Capsule()
          .frame(width: 10, height: 2)
        Text("Today")
          .font(.system(size: 12, weight: .semibold, design: .rounded))
        Spacer()
        Text("\(snapshot.doneCount)/\(total)")
          .font(.system(size: 11, weight: .medium, design: .rounded))
          .monospacedDigit()
      }
      Rectangle()
        .fill(.secondary.opacity(0.35))
        .frame(height: 1)
      if snapshot.goals.isEmpty {
        Text("No plan")
          .font(.system(size: 11, weight: .regular, design: .rounded))
      } else {
        ForEach(Array(snapshot.goals.prefix(3))) { goal in
          HStack(spacing: 4) {
            Image(systemName: goal.isDone ? "checkmark" : (goal.isMissed ? "xmark" : "circle"))
              .font(.system(size: 9, weight: .bold))
            Text(goal.text)
              .font(.system(size: 11, weight: .regular, design: .rounded))
              .lineLimit(1)
          }
        }
      }
    }
    .widgetURL(WidgetShared.openURL)
  }
}
