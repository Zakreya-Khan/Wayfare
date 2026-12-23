import UIKit
import LocalAuthentication
import UserNotifications

@main final class AppDelegate:UIResponder,UIApplicationDelegate {
    func application(_ application:UIApplication,configurationForConnecting session:UISceneSession,options:UIScene.ConnectionOptions)->UISceneConfiguration {
        let config=UISceneConfiguration(name:nil,sessionRole:session.role)
        config.delegateClass=SceneDelegate.self
        return config
    }
}

final class SceneDelegate:UIResponder,UIWindowSceneDelegate,UNUserNotificationCenterDelegate {
    var window:UIWindow?
    let planner=Planner()
    let curtain=UIView()
    let unlock=UIButton(type:.system)
    var locked=true
    var asking=false
    var auth:LAContext?
    var required:Bool { UserDefaults.standard.bool(forKey:"protect") }

    func scene(_ scene:UIScene,willConnectTo session:UISceneSession,options connectionOptions:UIScene.ConnectionOptions) {
        guard let ws=scene as? UIWindowScene else{return}
        let w=UIWindow(windowScene:ws)
        self.window=w
        w.rootViewController=planner
        w.makeKeyAndVisible()
        curtain.backgroundColor=UIColor(red:0.065,green:0.13,blue:0.22,alpha:1)
        curtain.frame=w.bounds
        curtain.autoresizingMask=[.flexibleWidth,.flexibleHeight]
        let mark=UIImageView(image:UIImage(named:"Mark"))
        mark.layer.cornerRadius=22;mark.clipsToBounds=true
        mark.translatesAutoresizingMaskIntoConstraints=false
        mark.widthAnchor.constraint(equalToConstant:96).isActive=true
        mark.heightAnchor.constraint(equalToConstant:96).isActive=true
        let label=UILabel()
        label.text="Wayfare";label.textColor = .white;label.font = .boldSystemFont(ofSize:32)
        unlock.setTitle("Unlock Wayfare",for:.normal)
        unlock.setTitleColor(.white,for:.normal)
        unlock.titleLabel?.font = .preferredFont(forTextStyle:.headline)
        unlock.addTarget(self,action:#selector(authenticate),for:.touchUpInside)
        let stack=UIStackView(arrangedSubviews:[mark,label,unlock])
        stack.axis = .vertical;stack.spacing=16;stack.alignment = .center;stack.translatesAutoresizingMaskIntoConstraints=false
        curtain.addSubview(stack)
        NSLayoutConstraint.activate([stack.centerXAnchor.constraint(equalTo:curtain.centerXAnchor),stack.centerYAnchor.constraint(equalTo:curtain.centerYAnchor)])
        w.addSubview(curtain)
        UNUserNotificationCenter.current().delegate=self
    }
    func sceneWillResignActive(_ scene:UIScene) {
        window?.bringSubviewToFront(curtain)
        curtain.isHidden=false
        planner.visible=false
    }
    func sceneDidEnterBackground(_ scene:UIScene){
        locked=true;unlock.isEnabled=true;auth?.invalidate();auth=nil;asking=false
        planner.nearby.stop()
    }
    func sceneDidBecomeActive(_ scene:UIScene){
        if !required || !locked {showPlanner()}else{authenticate()}
    }
    @objc func authenticate(){
        guard !asking,locked else{return}
        asking=true;unlock.isEnabled=false
        let ctx=LAContext();auth=ctx
        ctx.evaluatePolicy(.deviceOwnerAuthentication,localizedReason:"Unlock your itinerary and private documents"){[weak self] ok,_ in
            DispatchQueue.main.async{
                guard let self=self,self.auth===ctx else{return}
                self.asking=false;self.unlock.isEnabled=true
                if ok {
                    self.locked=false
                    if self.window?.windowScene?.activationState == .foregroundActive {self.showPlanner()}
                }
            }
        }
    }
    func showPlanner(){
        locked=false;curtain.isHidden=true;unlock.isEnabled=true
        planner.visible=true;planner.open()
    }
    func userNotificationCenter(_ center:UNUserNotificationCenter,willPresent notification:UNNotification) async -> UNNotificationPresentationOptions { [.banner,.sound] }
    func userNotificationCenter(_ center:UNUserNotificationCenter,didReceive response:UNNotificationResponse) async {
        await MainActor.run {self.planner.openToday=true;self.planner.showToday()}
    }
}
