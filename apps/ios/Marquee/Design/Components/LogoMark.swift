import SwiftUI

/// The Marquee mark: an M drawn in three parallel bands, like the speed lines on a
/// 1930s Streamline Moderne marquee. Same geometry as the web app's `LogoMark`
/// (apps/web/src/components/Logo.tsx), drawn in a 100-unit box. The middle band is
/// cut out, so the mark sits on any background.
struct LogoMark: View {
    var color: Color = .amber

    /// The drawing spans x 14...86 and y -1...90 (the pointed corners reach above 0).
    static let bounds = CGRect(x: 14, y: -1, width: 72, height: 91)

    var body: some View {
        Canvas { ctx, size in
            let b = Self.bounds
            let scale = min(size.width / b.width, size.height / b.height)
            ctx.translateBy(x: (size.width - b.width * scale) / 2, y: (size.height - b.height * scale) / 2)
            ctx.scaleBy(x: scale, y: scale)
            ctx.translateBy(x: -b.minX, y: -b.minY)
            func band(_ foot: CGFloat, _ width: CGFloat, _ shading: GraphicsContext.Shading) {
                var p = Path()
                p.move(to: CGPoint(x: 24, y: foot))
                p.addLine(to: CGPoint(x: 24, y: 26))
                p.addLine(to: CGPoint(x: 50, y: 56))
                p.addLine(to: CGPoint(x: 76, y: 26))
                p.addLine(to: CGPoint(x: 76, y: foot))
                ctx.stroke(p, with: shading, style: StrokeStyle(lineWidth: width, lineCap: .butt, lineJoin: .miter, miterLimit: 10))
            }
            band(82, 20, .color(color))
            ctx.blendMode = .clear
            band(86, 11, .color(.black))
            ctx.blendMode = .normal
            band(90, 4, .color(color))
        }
        .aspectRatio(Self.bounds.width / Self.bounds.height, contentMode: .fit)
        .accessibilityHidden(true)
    }
}

/// The mark beside the name, as on the sign-in page and the web header.
struct Wordmark: View {
    var size: CGFloat = 44

    var body: some View {
        HStack(alignment: .center, spacing: size * 0.22) {
            LogoMark().frame(height: size * 0.9)
            Text("Marquee")
                .font(.titleDisplay(size))
                .tracking(size * 0.04)
                .foregroundStyle(Color.textPrimary)
                .padding(.top, size * 0.08)
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("Marquee")
    }
}
