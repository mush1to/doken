import AVFoundation
import CoreGraphics
import Foundation
import VideoToolbox

enum DokenExportRenderer {
  static func draw(
    source: CVPixelBuffer,
    plan: DokenExportClipPlan,
    overlay: CGImage?,
    into destination: CVPixelBuffer,
    canvasWidth: Int,
    canvasHeight: Int
  ) -> Bool {
    guard canvasWidth > 0, canvasHeight > 0 else {
      return false
    }

    guard let sourceImage = image(from: source) else {
      return false
    }

    CVPixelBufferLockBaseAddress(destination, [])

    defer {
      CVPixelBufferUnlockBaseAddress(destination, [])
    }

    guard let baseAddress = CVPixelBufferGetBaseAddress(destination) else {
      return false
    }

    let bytesPerRow = CVPixelBufferGetBytesPerRow(destination)

    guard let context = CGContext(
      data: baseAddress,
      width: canvasWidth,
      height: canvasHeight,
      bitsPerComponent: 8,
      bytesPerRow: bytesPerRow,
      space: CGColorSpaceCreateDeviceRGB(),
      bitmapInfo: CGImageAlphaInfo.premultipliedFirst.rawValue | CGBitmapInfo.byteOrder32Little.rawValue
    ) else {
      return false
    }

    context.setFillColor(CGColor(red: 0, green: 0, blue: 0, alpha: 1))
    context.fill(CGRect(x: 0, y: 0, width: canvasWidth, height: canvasHeight))
    context.translateBy(x: 0, y: CGFloat(canvasHeight))
    context.scaleBy(x: 1, y: -1)

    let fit = DokenExportGeometry.fitRect(
      displayWidth: Double(plan.displaySize.width),
      displayHeight: Double(plan.displaySize.height),
      canvasWidth: canvasWidth,
      canvasHeight: canvasHeight
    )

    let destinationRect = CGRect(
      x: fit.rect.x,
      y: fit.rect.y,
      width: fit.rect.width,
      height: fit.rect.height
    )

    drawImage(
      sourceImage,
      naturalSize: plan.naturalSize,
      transform: plan.preferredTransform,
      into: destinationRect,
      context: context
    )

    if let overlay {
      drawImage(
        overlay,
        naturalSize: CGSize(width: canvasWidth, height: canvasHeight),
        transform: .identity,
        into: CGRect(x: 0, y: 0, width: canvasWidth, height: canvasHeight),
        context: context
      )
    }

    return true
  }

  private static func drawImage(
    _ image: CGImage,
    naturalSize: CGSize,
    transform: CGAffineTransform,
    into rect: CGRect,
    context: CGContext
  ) {
    let transformed = CGRect(origin: .zero, size: naturalSize).applying(transform)

    guard transformed.width > 0, transformed.height > 0, rect.width > 0, rect.height > 0 else {
      return
    }

    let normalized = transform.concatenating(
      CGAffineTransform(translationX: -transformed.minX, y: -transformed.minY)
    )
    let scale = rect.width / transformed.width

    context.saveGState()
    context.translateBy(x: rect.minX, y: rect.minY)
    context.scaleBy(x: scale, y: scale)
    context.concatenate(normalized)
    context.translateBy(x: 0, y: naturalSize.height)
    context.scaleBy(x: 1, y: -1)
    context.draw(image, in: CGRect(origin: .zero, size: naturalSize))
    context.restoreGState()
  }

  private static func image(from buffer: CVPixelBuffer) -> CGImage? {
    var created: CGImage?
    let status = VTCreateCGImageFromCVPixelBuffer(buffer, options: nil, imageOut: &created)

    if status != kCVReturnSuccess {
      return nil
    }

    return created
  }
}
