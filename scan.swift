import Foundation
import PDFKit
import Vision
import AppKit

func recognize(_ image:CGImage) throws ->String{
 let request=VNRecognizeTextRequest()
 request.recognitionLevel = .accurate
 request.usesLanguageCorrection=true
 request.recognitionLanguages=["en-US","es-ES"]
 try VNImageRequestHandler(cgImage:image,options:[:]).perform([request])
 return (request.results ?? []).compactMap{$0.topCandidates(1).first?.string}.joined(separator:"\n")
}
let bytes=FileHandle.standardInput.readDataToEndOfFile()
if bytes.starts(with:Data("%PDF".utf8)),let pdf=PDFDocument(data:bytes),!pdf.isLocked{
 for i in 0..<min(pdf.pageCount,20){
  guard let page=pdf.page(at:i) else { continue }
  if let text=page.string, text.count>12 {print(text)}
  else if let img=page.thumbnail(of:NSSize(width:1800,height:2400),for:.mediaBox).cgImage(forProposedRect:nil,context:nil,hints:nil){print(try recognize(img))}
 }
}else if let img=NSImage(data:bytes)?.cgImage(forProposedRect:nil,context:nil,hints:nil){print(try recognize(img))}
else{exit(1)}
