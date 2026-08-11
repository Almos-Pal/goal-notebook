import AppIntents
import WidgetKit

struct ToggleGoalIntent: AppIntent {
  static var title: LocalizedStringResource = "Toggle goal"
  static var description = IntentDescription("Mark a today's goal done or pending (intent only — proof photo is authoritative).")
  static var isDiscoverable = false

  @Parameter(title: "Goal ID")
  var goalId: String

  init() {}

  init(goalId: String) {
    self.goalId = goalId
  }

  func perform() async throws -> some IntentResult {
    WidgetShared.toggleGoal(id: goalId)
    return .result()
  }
}
