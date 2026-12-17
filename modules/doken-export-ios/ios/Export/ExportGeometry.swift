struct DokenExportMetrics {
  let frameWidth: Double
  let frameHeight: Double
  let timeFontSize: Double
  let timeLineHeight: Double
  let commentFontSize: Double
  let commentLineHeight: Double
  let commentMarginTop: Double
  let shadowOffsetY: Double
  let shadowRadius: Double
}

enum DokenExportGeometry {
  static func scale(overlay: DokenExportOverlay, width: Int, height: Int) -> Double {
    let widthScale = Double(width) / overlay.layout.baseWidth
    let heightScale = Double(height) / overlay.layout.baseHeight

    return min(widthScale, heightScale)
  }

  static func usesFullFrame(overlay: DokenExportOverlay) -> Bool {
    let limit = overlay.layout.compactMaxFontSize

    return overlay.timeFontSize > limit || overlay.commentFontSize > limit
  }

  static func metrics(overlay: DokenExportOverlay, width: Int, height: Int) -> DokenExportMetrics? {
    let scale = scale(overlay: overlay, width: width, height: height)

    let layout = overlay.layout
    let fullFrame = usesFullFrame(overlay: overlay)
    let frameWidth = (fullFrame ? layout.baseWidth : layout.compactWidth) * scale
    let frameHeight = (fullFrame ? layout.baseHeight : layout.compactHeight) * scale
    let timeFontSize = overlay.timeFontSize * scale
    let commentFontSize = overlay.commentFontSize * scale

    return DokenExportMetrics(
      frameWidth: frameWidth,
      frameHeight: frameHeight,
      timeFontSize: timeFontSize,
      timeLineHeight: timeFontSize * layout.lineHeightRatio,
      commentFontSize: commentFontSize,
      commentLineHeight: commentFontSize * layout.lineHeightRatio,
      commentMarginTop: overlay.textGap * scale,
      shadowOffsetY: layout.shadowOffset * scale,
      shadowRadius: layout.shadowRadius * scale
    )
  }

  static func fitRect(displayWidth: Double, displayHeight: Double, canvasWidth: Int, canvasHeight: Int) -> (x: Double, y: Double, width: Double, height: Double) {
    let scale = min(Double(canvasWidth) / displayWidth, Double(canvasHeight) / displayHeight)
    let width = displayWidth * scale
    let height = displayHeight * scale
    let x = (Double(canvasWidth) - width) / 2
    let y = (Double(canvasHeight) - height) / 2

    return (x, y, width, height)
  }
}
