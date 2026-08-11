import ExpoModulesCore
import WidgetKit

/**
 * Writes today's goal snapshot into the App Group for WidgetKit.
 * Dual-writes UserDefaults + a JSON file (extensions see the file more reliably).
 */
public class GoalWidgetStorageModule: Module {
  public func definition() -> ModuleDefinition {
    Name("GoalWidgetStorage")

    Function("setSnapshot") { (json: String, suiteName: String, fileName: String) -> Bool in
      guard let defaults = UserDefaults(suiteName: suiteName) else { return false }
      defaults.set(json, forKey: "todaySnapshot")
      defaults.synchronize()

      guard let container = FileManager.default.containerURL(
        forSecurityApplicationGroupIdentifier: suiteName
      ) else {
        return true
      }
      let url = container.appendingPathComponent(fileName)
      do {
        try json.data(using: .utf8)?.write(to: url, options: [.atomic])
      } catch {
        return false
      }
      return true
    }

    Function("getSnapshot") { (suiteName: String, fileName: String) -> String? in
      if let container = FileManager.default.containerURL(
        forSecurityApplicationGroupIdentifier: suiteName
      ) {
        let url = container.appendingPathComponent(fileName)
        if let data = try? Data(contentsOf: url),
           let raw = String(data: data, encoding: .utf8) {
          return raw
        }
      }
      return UserDefaults(suiteName: suiteName)?.string(forKey: "todaySnapshot")
    }

    Function("setPending") { (json: String, suiteName: String) in
      let defaults = UserDefaults(suiteName: suiteName)
      defaults?.set(json, forKey: "pendingToggles")
      defaults?.synchronize()
    }

    Function("getPending") { (suiteName: String) -> String? in
      UserDefaults(suiteName: suiteName)?.string(forKey: "pendingToggles")
    }

    Function("reloadWidgets") { (kind: String?) in
      if let kind = kind {
        WidgetCenter.shared.reloadTimelines(ofKind: kind)
      } else {
        WidgetCenter.shared.reloadAllTimelines()
      }
    }
  }
}
