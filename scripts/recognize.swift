// From the repository root, run xcrun swift scripts/recognize.swift.
// Full-image local OCR only. This program never receives target labels.
import Foundation
import Vision
import CryptoKit

let root = URL(fileURLWithPath: FileManager.default.currentDirectoryPath)
let out = root.appendingPathComponent("test-results/ocr")
try FileManager.default.createDirectory(at: out, withIntermediateDirectories: true)
let inputs: [(String, String)] = [
    ("cedar-grove", "1ba8fbdc51ce5c00efeec436cb151cc841ab11063bef0d77bfc37740d105abf9"),
    ("mg-cyclists", "9661a58f221a262b9bfb273055e91608221eae9945fba0d292971103d2e8c6c5"),
    ("neuschwanstein", "70216a8d785d199dcfaa0d6943283b45e1443fa5f93d3a36c2796d2c2c2ed86c"),
    ("wonderland", "7f2b121cdb7dae281d5d0f26e422a8a834f211d2cd83688f397b8fb5f45033e3")
]
func save(_ value: Any, _ name: String) throws {
    let data = try JSONSerialization.data(withJSONObject: value, options: [.prettyPrinted, .sortedKeys, .withoutEscapingSlashes])
    try data.write(to: out.appendingPathComponent(name), options: .withoutOverwriting)
}
// Refuse accidental repetition, including partial runs.
for (id, expected) in inputs {
    guard !FileManager.default.fileExists(atPath: out.appendingPathComponent("\(id).json").path) else {
        fatalError("An image result already exists; do not repeat successful requests.")
    }
    let data = try Data(contentsOf: root.appendingPathComponent("public/signs/\(id).jpg"))
    let hash = SHA256.hash(data: data).map { String(format: "%02x", $0) }.joined()
    guard hash == expected else { fatalError("Input SHA-256 mismatch: \(id)") }
}
let request = VNRecognizeTextRequest()
request.revision = VNRecognizeTextRequest.currentRevision
request.recognitionLevel = .accurate
request.usesLanguageCorrection = false
request.automaticallyDetectsLanguage = false
let supported = try request.supportedRecognitionLanguages()
let wanted = ["en-US", "de-DE"]
let chosen = wanted.filter { supported.contains($0) }
guard chosen.contains("en-US") else { fatalError("Required en-US recognition language is unavailable.") }
request.recognitionLanguages = chosen
let settings: [String: Any] = [
    "engine": "Apple Vision VNRecognizeTextRequest",
    "revision": request.revision,
    "recognitionLevel": "accurate",
    "recognitionLanguages": request.recognitionLanguages,
    "supportedRecognitionLanguages": supported,
    "usesLanguageCorrection": request.usesLanguageCorrection,
    "automaticallyDetectsLanguage": request.automaticallyDetectsLanguage,
    "customWords": request.customWords,
    "minimumTextHeight": request.minimumTextHeight,
    "regionOfInterest": "full image (engine default)",
    "candidateCount": 1,
    "imagePreprocessing": "none",
    "ordering": "Vision returned observation order",
    "osVersion": ProcessInfo.processInfo.operatingSystemVersionString,
    "startedAtUTC": ISO8601DateFormatter().string(from: Date())
]
try save(settings, "settings.json")
for (id, hash) in inputs {
    let handler = VNImageRequestHandler(url: root.appendingPathComponent("public/signs/\(id).jpg"), options: [:])
    try handler.perform([request])
    let lines: [[String: Any]] = (request.results ?? []).compactMap { observation in
        guard let candidate = observation.topCandidates(1).first else { return nil }
        return ["text": candidate.string, "confidence": candidate.confidence]
    }
    try save(["photo": id, "file": "public/signs/\(id).jpg", "sha256": hash, "requestCount": 1, "lines": lines], "\(id).json")
    print("\(id): \(lines.count) recognized lines")
}
