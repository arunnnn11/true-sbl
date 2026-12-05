import SwiftUI
import UIKit

/// True SBL palette: chalk white ground, iron black ink, bumper-plate red accent, steel teal support.
extension Color {
    private static func dyn(_ light: UInt32, _ dark: UInt32) -> Color {
        Color(UIColor { $0.userInterfaceStyle == .dark ? UIColor(hex: dark) : UIColor(hex: light) })
    }
    static let chalk = dyn(0xF3EFE6, 0x141210)
    static let card = dyn(0xFFFDF8, 0x1E1B18)
    static let iron = dyn(0x1A1714, 0xF2EDE3)
    static let muted = dyn(0x6C655B, 0xA59D91)
    static let line = dyn(0xE2DCCF, 0x34302B)
    static let plate = dyn(0xD93A25, 0xFF5A3C)
    static let steel = dyn(0x1F5866, 0x6DB5C4)
    static let soft = dyn(0xF8E3DD, 0x3A201B)
    static let ok = dyn(0x1F7A4D, 0x5FD39A)
    static let field = dyn(0xF6F2EA, 0x26221E)
    /// Fixed red for always-dark surfaces like the Live Activity.
    static let plateRed = Color(UIColor(hex: 0xFF5A3C))
}

extension UIColor {
    convenience init(hex: UInt32) {
        self.init(red: CGFloat((hex >> 16) & 0xFF) / 255, green: CGFloat((hex >> 8) & 0xFF) / 255,
                  blue: CGFloat(hex & 0xFF) / 255, alpha: 1)
    }
}

/// The bumper-plate mark used as the brand logo.
struct PlateMark: View {
    var size: CGFloat = 26
    var body: some View {
        ZStack {
            Circle().fill(Color.plateRed)
            Circle().fill(Color.black).frame(width: size * 0.54, height: size * 0.54)
            Circle().fill(Color(UIColor(hex: 0xF3EFE6))).frame(width: size * 0.36, height: size * 0.36)
        }
        .frame(width: size, height: size)
    }
}
