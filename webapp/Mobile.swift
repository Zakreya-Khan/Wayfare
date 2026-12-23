import Foundation
@main struct MobileSync {
    static func main(){
        do {
            let lib=TravelLibrary(dir:URL(fileURLWithPath:CommandLine.arguments[1],isDirectory:true))
            let request=FileHandle.standardInput.readDataToEndOfFile()
            guard request.count<=maxExchange else {throw SyncError.tooBig}
            let input=try object(request)
            var response:Record
            if input["read"] as? Bool==true {
                let db=try lib.load()
                response=try lib.payload(db)
                response["current"]=db["current"]
                response["macRevision"]=db["revision"]
            }else {
                let (data,_,_)=try lib.answer(request)
                response=try object(data)
            }
            if response["trips"] != nil {
                let hashes=try TravelLibrary.hashes(response)
                response["base"]=hashes
                if input["trips"] != nil {response["sameAsPhone"]=try TravelLibrary.hashes(input)==hashes}
            }
            let out=try json(response)
            guard out.count<maxExchange else {throw SyncError.tooBig}
            FileHandle.standardOutput.write(out)
        }catch SyncError.changed {exit(10)}
        catch SyncError.tooBig {exit(11)}
        catch {exit(12)}
    }
}
