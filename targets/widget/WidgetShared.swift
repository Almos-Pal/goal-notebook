import Foundation
import WidgetKit

enum WidgetShared {
  static let appGroupId = "group.app.goalnotebook.personal"
  static let snapshotKey = "todaySnapshot"
  static let pendingKey = "pendingToggles"
  static let openURL = URL(string: "goalnotebook://today")!

  static var defaults: UserDefaults {
    UserDefaults(suiteName: appGroupId) ?? .standard
  }

  struct GoalItem: Codable, Identifiable, Hashable {
    let id: String
    var text: String
    var status: String

    var isDone: Bool { status == "done" }
    var isMissed: Bool { status == "missed" }
  }

  struct Snapshot: Codable {
    var date: String
    var goals: [GoalItem]
    var updatedAt: String
    var revision: Int

    var doneCount: Int { goals.filter(\.isDone).count }
    var totalCount: Int { goals.count }

    static var empty: Snapshot {
      Snapshot(date: "", goals: [], updatedAt: "", revision: 0)
    }
  }

  struct PendingToggle: Codable {
    let goalId: String
    let status: String
    let date: String
    let at: String
  }

  static func loadSnapshot() -> Snapshot {
    // Prefer App Group file (more reliable across app ↔ extension).
    if let container = FileManager.default.containerURL(
      forSecurityApplicationGroupIdentifier: appGroupId
    ) {
      let url = container.appendingPathComponent("todaySnapshot.json")
      if let data = try? Data(contentsOf: url),
         let snap = try? JSONDecoder().decode(Snapshot.self, from: data) {
        return snap
      }
    }

    guard let raw = defaults.string(forKey: snapshotKey),
          let data = raw.data(using: .utf8),
          let snap = try? JSONDecoder().decode(Snapshot.self, from: data)
    else {
      return .empty
    }
    return snap
  }

  static func saveSnapshot(_ snapshot: Snapshot) {
    guard let data = try? JSONEncoder().encode(snapshot),
          let raw = String(data: data, encoding: .utf8)
    else { return }
    defaults.set(raw, forKey: snapshotKey)
    defaults.synchronize()

    if let container = FileManager.default.containerURL(
      forSecurityApplicationGroupIdentifier: appGroupId
    ) {
      let url = container.appendingPathComponent("todaySnapshot.json")
      try? data.write(to: url, options: [.atomic])
    }
  }

  static func loadPending() -> [PendingToggle] {
    guard let raw = defaults.string(forKey: pendingKey),
          let data = raw.data(using: .utf8),
          let items = try? JSONDecoder().decode([PendingToggle].self, from: data)
    else {
      return []
    }
    return items
  }

  static func savePending(_ items: [PendingToggle]) {
    guard let data = try? JSONEncoder().encode(items),
          let raw = String(data: data, encoding: .utf8)
    else { return }
    defaults.set(raw, forKey: pendingKey)
  }

  static func toggleGoal(id: String) {
    var snap = loadSnapshot()
    guard let idx = snap.goals.firstIndex(where: { $0.id == id }) else { return }
    let goal = snap.goals[idx]
    if goal.isMissed { return }

    let nextStatus = goal.isDone ? "pending" : "done"
    snap.goals[idx].status = nextStatus
    snap.updatedAt = ISO8601DateFormatter().string(from: Date())
    snap.revision += 1
    saveSnapshot(snap)

    var pending = loadPending()
    pending.append(
      PendingToggle(
        goalId: id,
        status: nextStatus,
        date: snap.date,
        at: snap.updatedAt
      )
    )
    savePending(pending)

    WidgetCenter.shared.reloadTimelines(ofKind: GoalTodayWidget.kind)
  }
}
