import Foundation
import UserNotifications
import Security

enum FlightProvider {
    static var keyQuery:[String:Any] {
        [kSecClass as String:kSecClassGenericPassword,kSecAttrService as String:"Wayfare.Flights",kSecAttrAccount as String:"aviationstack"]
    }
    static var key:String? {
        var q=keyQuery
        q[kSecReturnData as String]=true
        var item:CFTypeRef?
        guard SecItemCopyMatching(q as CFDictionary,&item)==errSecSuccess,let bytes=item as? Data else{return nil}
        return String(data:bytes,encoding:.utf8)
    }
    static func setKey(_ value:String)throws {
        let q=keyQuery
        let data=[kSecValueData as String:Data(value.utf8),kSecAttrAccessible as String:kSecAttrAccessibleWhenUnlockedThisDeviceOnly] as [String:Any]
        if value.isEmpty {
            let result=SecItemDelete(q as CFDictionary)
            guard result==errSecSuccess || result==errSecItemNotFound else {throw SyncError.damaged}
        }else if SecItemUpdate(q as CFDictionary,data as CFDictionary)==errSecItemNotFound {
            guard SecItemAdd(q.merging(data){_,new in new} as CFDictionary,nil)==errSecSuccess else {throw SyncError.damaged}
        }
        guard key==(value.isEmpty ? nil : value) else {throw SyncError.damaged}
    }
    static func report(_ p:[String:String]) async throws -> String {
        guard let key=key,let number=p["number"],let date=p["date"],let origin=p["origin"],let destination=p["destination"] else {throw SyncError.disconnected}
        var url=URLComponents(string:"https://api.aviationstack.com/v1/flights")!
        url.queryItems=["access_key":key,"flight_iata":number,"flight_date":date,"dep_iata":origin,"arr_iata":destination].map{URLQueryItem(name:$0.key,value:$0.value)}
        let config=URLSessionConfiguration.ephemeral
        config.timeoutIntervalForRequest=18
        let session=URLSession(configuration:config,delegate:NoRedirect(),delegateQueue:nil)
        defer {session.finishTasksAndInvalidate()}
        let (data,res)=try await session.data(from:url.url!)
        guard (res as? HTTPURLResponse)?.statusCode==200,data.count<4_000_000,
              let result=String(data:data,encoding:.utf8) else {throw SyncError.disconnected}
        return result
    }
}
final class NoRedirect:NSObject,URLSessionTaskDelegate {
    func urlSession(_ session:URLSession,task:URLSessionTask,willPerformHTTPRedirection response:HTTPURLResponse,newRequest request:URLRequest,completionHandler:@escaping (URLRequest?)->Void){completionHandler(nil)}
}

@MainActor final class TravelAlerts {
    struct Alert:Decodable {let id:String;let at:Double;let title:String;let body:String}
    let center=UNUserNotificationCenter.current()
    var generation=0
    func schedule(_ source:String) async throws -> Int {
        generation+=1
        let version=generation
        let items=try JSONDecoder().decode([Alert].self,from:Data(source.utf8))
        let old=await center.pendingNotificationRequests().filter{$0.identifier.hasPrefix("wayfare.")}
        guard version==generation else{return 0}
        let enabled=UserDefaults.standard.integer(forKey:"minutes")>0
        let next=enabled ? Array(items.filter{$0.at>Date().timeIntervalSince1970+1}.prefix(60)) : []
        var keep=Set<String>()
        for item in next {
            guard version==generation else{return 0}
            let content=UNMutableNotificationContent()
            content.title=item.title;content.body=item.body;content.sound = .default
            let id="wayfare."+item.id
            keep.insert(id)
            var calendar=Calendar(identifier:.gregorian);calendar.timeZone=TimeZone(secondsFromGMT:0)!
            var parts=calendar.dateComponents([.year,.month,.day,.hour,.minute,.second],from:Date(timeIntervalSince1970:item.at))
            parts.timeZone=calendar.timeZone;parts.calendar=calendar
            let trigger=UNCalendarNotificationTrigger(dateMatching:parts,repeats:false)
            try await center.add(UNNotificationRequest(identifier:id,content:content,trigger:trigger))
        }
        if version==generation {center.removePendingNotificationRequests(withIdentifiers:old.map{$0.identifier}.filter{!keep.contains($0)})}
        return next.count
    }
}
