require "json"

package = JSON.parse(File.read(File.join(__dir__, "package.json")))

Pod::Spec.new do |s|
  s.name         = "doken-export-ios"
  s.version      = package["version"]
  s.summary      = package["description"]
  s.homepage     = package["homepage"]
  s.license      = package["license"]
  s.authors      = package["author"]
  s.platforms    = { :ios => min_ios_version_supported }
  s.source       = { :git => "https://github.com/mush1to/doken.git", :tag => "#{s.version}" }
  s.source_files = "ios/**/*.{h,m,mm,swift}"
  s.public_header_files = "ios/DokenExportCoreBridge.h"
  s.private_header_files = "ios/DokenExport.h", "ios/DokenSave.h"
  s.swift_version = "5.0"
  s.frameworks   = "AVFoundation", "CoreMedia", "CoreText", "QuartzCore", "VideoToolbox", "AudioToolbox"
  s.weak_frameworks = "BackgroundTasks"

  s.dependency "React-Core"

  install_modules_dependencies(s)

  s.pod_target_xcconfig = (s.attributes_hash["pod_target_xcconfig"] || {}).merge({
    "DEFINES_MODULE" => "YES",
  })
end
