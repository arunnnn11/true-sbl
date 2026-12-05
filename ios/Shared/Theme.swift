import SwiftUI
import UIKit

/// Two dark themes, matching the web app: Monochrome (default) and Navy & Ice.
/// A members-only training ledger: black lacquer, hairline rules, engraved numbers.
enum AppTheme: String, CaseIterable, Identifiable {
    case mono, ice
    var id: String { rawValue }
    var label: String { self == .mono ? "Monochrome" : "Navy & Ice" }

    static let storageKey = "truesbl.theme"
    static var current: AppTheme { AppTheme(rawValue: UserDefaults.standard.string(forKey: storageKey) ?? "") ?? .mono }

    struct Palette {
        let bg, card, ink, muted, line, accent, accentInk, steel, field: UInt32
        let soft: (UInt32, CGFloat)
    }
    var palette: Palette {
        switch self {
        case .mono:
            return Palette(bg: 0x000000, card: 0x0C0C0C, ink: 0xF4F4F4, muted: 0x8A8A8A, line: 0x222222,
                           accent: 0xFFFFFF, accentInk: 0x000000, steel: 0xB5B5B5, field: 0x151515, soft: (0xFFFFFF, 0.08))
        case .ice:
            return Palette(bg: 0x060A13, card: 0x0C1220, ink: 0xE6EEF9, muted: 0x8592A8, line: 0x1A2436,
                           accent: 0x9CD3FF, accentInk: 0x04101E, steel: 0xA8BFD8, field: 0x111A29, soft: (0x9CD3FF, 0.11))
        }
    }
}

extension Color {
    private static func themed(_ pick: @escaping (AppTheme.Palette) -> UInt32) -> Color {
        Color(UIColor { _ in UIColor(hex: pick(AppTheme.current.palette)) })
    }
    // Names kept from the first version of the app; they now follow the selected theme.
    static let chalk = themed { $0.bg }          // page background
    static let card = themed { $0.card }
    static let iron = themed { $0.ink }          // main text
    static let muted = themed { $0.muted }
    static let line = themed { $0.line }         // hairline rules
    static let plate = themed { $0.accent }      // accent
    static let accentInk = themed { $0.accentInk } // text on accent
    static let steel = themed { $0.steel }
    static let field = themed { $0.field }
    static let soft = Color(UIColor { _ in let s = AppTheme.current.palette.soft; return UIColor(hex: s.0).withAlphaComponent(s.1) })
    static let ok = Color(UIColor(hex: 0xA9C9B4))       // muted sage for done
    static let danger = Color(UIColor(hex: 0xE0806F))

    init(hex: UInt32) { self.init(UIColor(hex: hex)) }
}

extension UIColor {
    convenience init(hex: UInt32) {
        self.init(red: CGFloat((hex >> 16) & 0xFF) / 255, green: CGFloat((hex >> 8) & 0xFF) / 255,
                  blue: CGFloat(hex & 0xFF) / 255, alpha: 1)
    }
}

/// The barbell "T" monogram: plates in the ink colour, bar and upright in the accent.
struct BrandMark: View {
    var size: CGFloat = 28
    var ink: Color = .iron
    var accent: Color = .plate

    var body: some View {
        Canvas { ctx, sz in
            let k = sz.width / 32
            func r(_ x: CGFloat, _ y: CGFloat, _ w: CGFloat, _ h: CGFloat, _ rad: CGFloat) -> Path {
                Path(roundedRect: CGRect(x: x * k, y: y * k, width: w * k, height: h * k), cornerRadius: rad * k)
            }
            for p in [r(2, 5.6, 2.4, 7, 0.6), r(5.2, 3, 3.4, 12.2, 0.8), r(23.4, 3, 3.4, 12.2, 0.8), r(27.6, 5.6, 2.4, 7, 0.6)] {
                ctx.fill(p, with: .color(ink))
            }
            ctx.fill(r(8.6, 7.9, 14.8, 2.4, 0.5), with: .color(accent))
            ctx.fill(r(14.3, 9.6, 3.4, 19.4, 0.8), with: .color(accent))
        }
        .frame(width: size, height: size)
        .accessibilityHidden(true)
    }
}
