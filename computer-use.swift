// Local stdio MCP server. No network listener, clipboard or on-disk screenshots.
import AppKit
import ScreenCaptureKit

typealias Object = [String: Any]
let zen = CommandLine.arguments.dropFirst().first == "--zen"
let zenID = "app.zen-browser.zen"
let toolName = zen ? "browser_zen" : "computer"
let zenDescription = """
Use this browser tool for web tasks in the user's real Zen browser with existing tabs and logins. Use activate to bring Zen forward or navigate with an http(s) url to open it in Zen. Take a screenshot before input and after changes. Click or move using window screenshot pixels. Move over the page before scroll (positive lines up). Manage tabs with key (ctrl+tab to switch, cmd+t to open the new-tab search, then type a URL and press enter). Verify each change with screenshot. There is no DOM or tab-list API. Avoid closing user tabs. Never enter secrets or approve security prompts.
"""

struct Target: Equatable {
    let pid: pid_t
    let id: CGWindowID
    let bounds: CGRect
}

var lastShot: Target?

@MainActor func currentZen() throws -> Target {
    guard let app = NSWorkspace.shared.frontmostApplication, app.bundleIdentifier == zenID,
          let windows = CGWindowListCopyWindowInfo([.optionOnScreenOnly,.excludeDesktopElements], kCGNullWindowID) as? [Object],
          let window = windows.first(where: { $0[kCGWindowLayer as String] as? Int == 0 }),
          window[kCGWindowOwnerPID as String] as? pid_t == app.processIdentifier,
          let id = window[kCGWindowNumber as String] as? CGWindowID,
          let rect = window[kCGWindowBounds as String] as? NSDictionary,
          let bounds = CGRect(dictionaryRepresentation:rect), !bounds.isEmpty
    else { throw Failure("Bring a Zen window to the front with activate, then take a screenshot.") }
    return Target(pid:app.processIdentifier, id:id, bounds:bounds)
}

@MainActor func openZen(_ address: String?) async throws -> [Object] {
    guard let app = NSWorkspace.shared.urlForApplication(withBundleIdentifier:zenID) else { throw Failure("Zen is not installed") }
    let config = NSWorkspace.OpenConfiguration()
    config.activates = true
    if let address {
        guard let url = URL(string:address), ["http","https"].contains(url.scheme?.lowercased() ?? ""),
              url.host?.isEmpty == false, url.user == nil, url.password == nil else { throw Failure("Expected an HTTP(S) URL without credentials") }
        _ = try await NSWorkspace.shared.open([url], withApplicationAt:app, configuration:config)
    } else {
        _ = try await NSWorkspace.shared.openApplication(at:app, configuration:config)
    }
    return [text("Zen requested. Take a screenshot to verify the page.")]
}

let actions = (zen ? ["activate","navigate"] : ["request_permissions"]) + ["status", "screenshot", "move", "click", "double_click", "right_click", "scroll", "type", "key"]
let tool: Object = [
    "name": toolName,
    "description": zen ? zenDescription : "Control the user's Mac for requested desktop tasks only. For browser tabs, discover the separate dsh_browser tool browser_zen. Check status first. request_permissions opens macOS prompts only on user request. Screenshot shows the main display. Use its image pixel coordinates for pointer actions. Scroll by signed vertical lines (positive up). Type literal text or press a shortcut such as cmd+shift+s. Verify the target before input. Never enter secrets or approve security prompts.",
    "inputSchema": [
        "type": "object", "required": ["action"], "additionalProperties": false,
        "properties": [
            "action": ["type":"string", "enum":actions],
            "x": ["type":"integer"], "y": ["type":"integer"],
            "lines": ["type":"integer"], "text": ["type":"string"], "key": ["type":"string"]
        ].merging(zen ? ["url":["type":"string"]] : [:]) { old, _ in old } as Object
    ] as Object
]

struct Failure: Error { let message: String; init(_ message: String) { self.message = message } }
func text(_ message: String) -> Object { ["type":"text", "text":message] }

@MainActor func send(_ event: CGEvent) throws {
    if zen {
        let target = try currentZen()
        guard target == lastShot else { throw Failure("Zen window changed") }
        if event.type == .keyDown || event.type == .keyUp {
            event.postToPid(target.pid)
        } else {
            event.post(tap:.cghidEventTap)
        }
    } else {
        event.post(tap:.cghidEventTap)
    }
}

@MainActor func press(_ key: UInt16, flags: CGEventFlags = [], characters: [UInt16] = []) throws {
    for down in [true, false] {
        guard let event = CGEvent(keyboardEventSource:nil, virtualKey:key, keyDown:down) else { throw Failure("Cannot create keyboard event") }
        event.flags = flags
        if !characters.isEmpty { event.keyboardSetUnicodeString(stringLength:characters.count, unicodeString:characters) }
        try send(event)
    }
}

@MainActor func shortcut(_ value: String) throws {
    let keys: [String:UInt16] = [
        "a":0,"s":1,"d":2,"f":3,"h":4,"g":5,"z":6,"x":7,"c":8,"v":9,"b":11,"q":12,"w":13,"e":14,"r":15,"y":16,"t":17,
        "1":18,"2":19,"3":20,"4":21,"6":22,"5":23,"=":24,"9":25,"7":26,"-":27,"8":28,"0":29,"]":30,"o":31,"u":32,
        "[":33,"i":34,"p":35,"return":36,"enter":36,"l":37,"j":38,"k":40,",":43,"/":44,"n":45,"m":46,".":47,
        "tab":48,"space":49,"backspace":51,"esc":53,"escape":53,"delete":117,"left":123,"right":124,"down":125,"up":126
    ]
    let modifiers: [String:CGEventFlags] = ["cmd":.maskCommand,"shift":.maskShift,"ctrl":.maskControl,"alt":.maskAlternate,"option":.maskAlternate]
    var parts = value.lowercased().components(separatedBy:"+")
    guard let last = parts.popLast(), let key = keys[last] else { throw Failure("Unknown key") }
    var flags = CGEventFlags()
    for part in parts {
        guard let flag = modifiers[part] else { throw Failure("Unknown modifier") }
        flags.insert(flag)
    }
    try press(key, flags:flags)
}

@MainActor func perform(_ args: Object) async throws -> [Object] {
    guard let action = args["action"] as? String, actions.contains(action) else { throw Failure("Invalid action") }
    if action == "request_permissions" {
        if !CGPreflightScreenCaptureAccess() { _ = CGRequestScreenCaptureAccess() }
        if !AXIsProcessTrusted() { _ = AXIsProcessTrustedWithOptions(["AXTrustedCheckOptionPrompt":true] as CFDictionary) }
    }
    if action == "status" || action == "request_permissions" {
        let permissions = "Screen Recording: \(CGPreflightScreenCaptureAccess()), Accessibility: \(AXIsProcessTrusted())"
        guard zen else {
            return [text(permissions + ". For browser tabs, look up mcp__dsh_browser__browser_zen (including deferred tools) and check its status separately.")]
        }
        let installed = NSWorkspace.shared.urlForApplication(withBundleIdentifier: zenID) != nil
        let front = (try? currentZen()) != nil
        return [text("\(permissions). Zen installed: \(installed), window in front: \(front). Use activate, then screenshot. Manage tabs visually with key (ctrl+tab to switch, cmd+t for new-tab search). Verify with screenshot.")]
    }
    if zen && (action == "activate" || action == "navigate") {
        lastShot = nil
        return try await openZen(action == "navigate" ? (args["url"] as? String ?? "") : nil)
    }
    let target = zen ? try currentZen() : nil
    let display = CGMainDisplayID()
    let bounds = target?.bounds ?? CGDisplayBounds(display)
    let scale = min(1, 1600 / bounds.width)
    let width = Int(bounds.width * scale), height = Int(bounds.height * scale)
    if action == "screenshot" {
        guard CGPreflightScreenCaptureAccess() else { throw Failure("Screen Recording permission required") }
        let content = try await SCShareableContent.excludingDesktopWindows(false, onScreenWindowsOnly:true)
        let filter: SCContentFilter
        if let target {
            guard let window = content.windows.first(where: { $0.windowID == target.id && $0.owningApplication?.processID == target.pid }) else { throw Failure("Zen window unavailable") }
            filter = SCContentFilter(desktopIndependentWindow:window)
        } else {
            guard let screen = content.displays.first(where: { $0.displayID == display }) else { throw Failure("Main display unavailable") }
            filter = SCContentFilter(display:screen, excludingWindows:[])
        }
        let config = SCStreamConfiguration()
        config.width = width
        config.height = height
        let image = try await SCScreenshotManager.captureImage(contentFilter:filter, configuration:config)
        let bitmap = NSBitmapImageRep(cgImage:image)
        guard let data = bitmap.representation(using:.jpeg, properties:[.compressionFactor:0.76]) else { throw Failure("JPEG encoding failed") }
        lastShot = target
        return [text("\(width) x \(height)"), ["type":"image","mimeType":"image/jpeg","data":data.base64EncodedString()]]
    }
    guard target == lastShot else { throw Failure("Take a fresh Zen screenshot before input") }
    guard AXIsProcessTrusted() else { throw Failure("Accessibility permission required") }
    switch action {
    case "type":
        guard let value = args["text"] as? String, (1...2000).contains(value.utf16.count) else { throw Failure("Expected 1–2000 UTF-16 units") }
        for scalar in value.unicodeScalars { try press(0, characters:Array(String(scalar).utf16)) }
    case "key":
        try shortcut(args["key"] as? String ?? "")
    case "scroll":
        if let target {
            guard let pointer = CGEvent(source:nil)?.location, target.bounds.contains(pointer) else {
                throw Failure("Move the pointer over the Zen page before scrolling")
            }
        }
        guard let lines = args["lines"] as? Int, (-100...100).contains(lines),
              let event = CGEvent(scrollWheelEvent2Source:nil, units:.line, wheelCount:1, wheel1:Int32(lines), wheel2:0, wheel3:0) else { throw Failure("Expected lines between -100 and 100") }
        try send(event)
    default:
        guard let x = args["x"] as? Int, let y = args["y"] as? Int, (0..<width).contains(x), (0..<height).contains(y) else { throw Failure("Expected x,y inside screenshot") }
        let point = CGPoint(x:bounds.minX + CGFloat(x)*bounds.width/CGFloat(width), y:bounds.minY + CGFloat(y)*bounds.height/CGFloat(height))
        let right = action == "right_click"
        func mouse(_ kind: CGEventType, _ count: Int64) throws {
            guard let event = CGEvent(mouseEventSource:nil, mouseType:kind, mouseCursorPosition:point, mouseButton:right ? .right : .left) else { throw Failure("Cannot create mouse event") }
            event.setIntegerValueField(.mouseEventClickState, value:count)
            try send(event)
        }
        try mouse(.mouseMoved, 0)
        if action != "move" {
            for count: Int64 in 1...(action == "double_click" ? 2 : 1) {
                try mouse(right ? .rightMouseDown : .leftMouseDown, count)
                try mouse(right ? .rightMouseUp : .leftMouseUp, count)
            }
        }
    }
    return [text("Event posted")]
}

while let line = readLine() {
    guard let request = try? JSONSerialization.jsonObject(with:Data(line.utf8)) as? Object, let id = request["id"] else { continue }
    let params = request["params"] as? Object ?? [:]
    var reply: Object = ["jsonrpc":"2.0","id":id]
    switch request["method"] as? String {
    case "initialize":
        reply["result"] = ["protocolVersion":"2025-06-18","capabilities":["tools":Object()],"serverInfo":["name":zen ? "dsh-zen" : "dsh-computer","version":"1.0.0"]] as Object
    case "ping": reply["result"] = Object()
    case "tools/list": reply["result"] = ["tools":[tool]]
    case "tools/call":
        do {
            guard params["name"] as? String == toolName else { throw Failure("Unknown tool") }
            reply["result"] = ["content":try await perform(params["arguments"] as? Object ?? [:])]
        } catch {
            reply["result"] = ["isError":true,"content":[text((error as? Failure)?.message ?? error.localizedDescription)]] as Object
        }
    default: reply["error"] = ["code":-32601,"message":"Method not found"] as Object
    }
    FileHandle.standardOutput.write(try JSONSerialization.data(withJSONObject:reply) + Data([10]))
}
