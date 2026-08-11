import UserNotifications

/// Downloads friend avatar images for remote Expo pushes (`richContent.image` / `avatar_url`).
final class NotificationService: UNNotificationServiceExtension {
  private var contentHandler: ((UNNotificationContent) -> Void)?
  private var bestAttemptContent: UNMutableNotificationContent?

  override func didReceive(
    _ request: UNNotificationRequest,
    withContentHandler contentHandler: @escaping (UNNotificationContent) -> Void
  ) {
    self.contentHandler = contentHandler
    bestAttemptContent = (request.content.mutableCopy() as? UNMutableNotificationContent)

    guard let bestAttemptContent else {
      contentHandler(request.content)
      return
    }

    guard let imageURL = Self.imageURL(from: request.content.userInfo) else {
      contentHandler(bestAttemptContent)
      return
    }

    downloadAttachment(from: imageURL) { attachment in
      if let attachment {
        bestAttemptContent.attachments = [attachment]
      }
      contentHandler(bestAttemptContent)
    }
  }

  override func serviceExtensionTimeWillExpire() {
    if let contentHandler, let bestAttemptContent {
      contentHandler(bestAttemptContent)
    }
  }

  private static func imageURL(from userInfo: [AnyHashable: Any]) -> URL? {
    let candidates: [String?] = [
      userInfo["image_url"] as? String,
      userInfo["avatar_url"] as? String,
      (userInfo["data"] as? [String: Any])?["avatar_url"] as? String,
      (userInfo["data"] as? [String: Any])?["image_url"] as? String,
      (userInfo["_richContent"] as? [String: Any])?["image"] as? String,
      (userInfo["body"] as? [String: Any])?["avatar_url"] as? String,
      ((userInfo["body"] as? [String: Any])?["_richContent"] as? [String: Any])?["image"] as? String,
    ]

    if let direct = candidates.compactMap({ $0 }).first, let url = URL(string: direct), url.scheme?.hasPrefix("http") == true {
      return url
    }

    // Expo sometimes stringifies the `body` / data blob.
    if let bodyString = userInfo["body"] as? String,
       let data = bodyString.data(using: .utf8),
       let json = try? JSONSerialization.jsonObject(with: data) as? [String: Any] {
      let nested = [
        json["avatar_url"] as? String,
        json["image_url"] as? String,
        (json["_richContent"] as? [String: Any])?["image"] as? String,
      ]
      if let s = nested.compactMap({ $0 }).first, let url = URL(string: s), url.scheme?.hasPrefix("http") == true {
        return url
      }
    }

    return nil
  }

  private func downloadAttachment(from url: URL, completion: @escaping (UNNotificationAttachment?) -> Void) {
    let task = URLSession.shared.downloadTask(with: url) { tempURL, response, _ in
      guard let tempURL else {
        completion(nil)
        return
      }
      let ext: String
      if let mime = (response as? HTTPURLResponse)?.mimeType, mime.contains("png") {
        ext = "png"
      } else {
        ext = "jpg"
      }
      let dest = URL(fileURLWithPath: NSTemporaryDirectory())
        .appendingPathComponent(UUID().uuidString)
        .appendingPathExtension(ext)
      do {
        try? FileManager.default.removeItem(at: dest)
        try FileManager.default.moveItem(at: tempURL, to: dest)
        let attachment = try UNNotificationAttachment(
          identifier: "friend-avatar",
          url: dest,
          options: [UNNotificationAttachmentOptionsTypeHintKey: ext == "png" ? "public.png" : "public.jpeg"]
        )
        completion(attachment)
      } catch {
        completion(nil)
      }
    }
    task.resume()
  }
}
