import CoreGraphics
import CoreText
import Foundation
import QuartzCore

enum DokenExportTextOverlay {
  static func image(
    timeLabel: String,
    comment: String,
    overlay: DokenExportOverlay,
    canvasWidth: Int,
    canvasHeight: Int
  ) -> CGImage? {
    guard canvasWidth > 0, canvasHeight > 0 else {
      return nil
    }

    guard let metrics = DokenExportGeometry.metrics(overlay: overlay, width: canvasWidth, height: canvasHeight) else {
      return nil
    }

    let frameWidth = CGFloat(metrics.frameWidth)
    let frameHeight = CGFloat(metrics.frameHeight)
    let timeFont = font(name: overlay.timeFont, size: CGFloat(metrics.timeFontSize))
    let commentFont = font(name: overlay.commentFont, size: CGFloat(metrics.commentFontSize))

    let timeHeight = max(1, measure(text: timeLabel, font: timeFont, lineHeight: CGFloat(metrics.timeLineHeight), width: frameWidth))
    let hasComment = comment.isEmpty == false
    let commentHeight = hasComment
      ? max(1, measure(text: comment, font: commentFont, lineHeight: CGFloat(metrics.commentLineHeight), width: frameWidth))
      : 0
    let gap = hasComment ? CGFloat(metrics.commentMarginTop) : 0
    let blockHeight = timeHeight + gap + commentHeight
    let top = max(0, (frameHeight - blockHeight) / 2)

    let root = CALayer()
    root.frame = CGRect(x: 0, y: 0, width: canvasWidth, height: canvasHeight)
    root.contentsScale = 1
    root.masksToBounds = false

    let container = CALayer()
    container.frame = CGRect(
      x: (CGFloat(canvasWidth) - frameWidth) / 2,
      y: (CGFloat(canvasHeight) - frameHeight) / 2,
      width: frameWidth,
      height: frameHeight
    )
    container.contentsScale = 1
    container.masksToBounds = true
    root.addSublayer(container)

    let timeLayer = makeLayer(
      text: timeLabel,
      font: timeFont,
      fontSize: CGFloat(metrics.timeFontSize),
      lineHeight: CGFloat(metrics.timeLineHeight),
      width: frameWidth,
      height: timeHeight,
      shadowOffsetY: CGFloat(metrics.shadowOffsetY),
      shadowRadius: CGFloat(metrics.shadowRadius)
    )
    timeLayer.frame = CGRect(x: 0, y: frameHeight - top - timeHeight, width: frameWidth, height: timeHeight)
    container.addSublayer(timeLayer)

    if hasComment {
      let commentLayer = makeLayer(
        text: comment,
        font: commentFont,
        fontSize: CGFloat(metrics.commentFontSize),
        lineHeight: CGFloat(metrics.commentLineHeight),
        width: frameWidth,
        height: commentHeight,
        shadowOffsetY: CGFloat(metrics.shadowOffsetY),
        shadowRadius: CGFloat(metrics.shadowRadius)
      )
      commentLayer.frame = CGRect(
        x: 0,
        y: timeLayer.frame.minY - gap - commentHeight,
        width: frameWidth,
        height: commentHeight
      )
      container.addSublayer(commentLayer)
    }

    guard let context = CGContext(
      data: nil,
      width: canvasWidth,
      height: canvasHeight,
      bitsPerComponent: 8,
      bytesPerRow: 0,
      space: CGColorSpaceCreateDeviceRGB(),
      bitmapInfo: CGImageAlphaInfo.premultipliedFirst.rawValue
    ) else {
      return nil
    }

    context.setShouldAntialias(true)
    context.interpolationQuality = .high
    root.render(in: context)

    return context.makeImage()
  }

  private static func font(name: String, size: CGFloat) -> CTFont {
    let created = CTFontCreateWithName(name as CFString, size, nil)
    let resolved = CTFontCopyPostScriptName(created) as String

    if resolved == name {
      return created
    }

    return CTFontCreateUIFontForLanguage(.system, size, nil) ?? created
  }

  private static func paragraphStyle(lineHeight: CGFloat) -> CTParagraphStyle {
    var alignment: CTTextAlignment = .center
    var height = lineHeight

    return withUnsafePointer(to: &alignment) { alignmentPointer in
      withUnsafePointer(to: &height) { heightPointer in
        let settings = [
          CTParagraphStyleSetting(
            spec: .alignment,
            valueSize: MemoryLayout<CTTextAlignment>.size,
            value: alignmentPointer
          ),
          CTParagraphStyleSetting(
            spec: .minimumLineHeight,
            valueSize: MemoryLayout<CGFloat>.size,
            value: heightPointer
          ),
          CTParagraphStyleSetting(
            spec: .maximumLineHeight,
            valueSize: MemoryLayout<CGFloat>.size,
            value: heightPointer
          ),
        ]

        return CTParagraphStyleCreate(settings, settings.count)
      }
    }
  }

  private static func attributedText(text: String, font: CTFont, lineHeight: CGFloat) -> NSAttributedString {
    let attributes: [NSAttributedString.Key: Any] = [
      NSAttributedString.Key(kCTFontAttributeName as String): font,
      NSAttributedString.Key(kCTForegroundColorAttributeName as String): CGColor(
        red: 1,
        green: 1,
        blue: 1,
        alpha: 1
      ),
      NSAttributedString.Key(kCTParagraphStyleAttributeName as String): paragraphStyle(lineHeight: lineHeight),
    ]

    return NSAttributedString(string: text, attributes: attributes)
  }

  private static func measure(text: String, font: CTFont, lineHeight: CGFloat, width: CGFloat) -> CGFloat {
    let attributed = attributedText(text: text, font: font, lineHeight: lineHeight)
    let framesetter = CTFramesetterCreateWithAttributedString(attributed)
    let size = CTFramesetterSuggestFrameSizeWithConstraints(
      framesetter,
      CFRange(location: 0, length: 0),
      nil,
      CGSize(width: width, height: .greatestFiniteMagnitude),
      nil
    )

    return ceil(size.height) + 1
  }

  private static func makeLayer(
    text: String,
    font: CTFont,
    fontSize: CGFloat,
    lineHeight: CGFloat,
    width: CGFloat,
    height: CGFloat,
    shadowOffsetY: CGFloat,
    shadowRadius: CGFloat
  ) -> CATextLayer {
    let layer = CATextLayer()
    layer.string = attributedText(text: text, font: font, lineHeight: lineHeight)
    layer.font = CTFontCopyGraphicsFont(font, nil)
    layer.fontSize = fontSize
    layer.frame = CGRect(x: 0, y: 0, width: width, height: height)
    layer.isWrapped = true
    layer.alignmentMode = .center
    layer.truncationMode = .none
    layer.contentsScale = 1
    layer.shadowColor = CGColor(red: 0, green: 0, blue: 0, alpha: 1)
    layer.shadowOpacity = 0.8
    layer.shadowOffset = CGSize(width: 0, height: -shadowOffsetY)
    layer.shadowRadius = shadowRadius

    return layer
  }
}
