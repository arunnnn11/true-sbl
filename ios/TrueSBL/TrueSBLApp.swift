import SwiftUI

@main
struct TrueSBLApp: App {
    @StateObject private var store = AppStore.shared
    @Environment(\.scenePhase) private var scenePhase

    var body: some Scene {
        WindowGroup {
            RootView()
                .environmentObject(store)
                .tint(.plate)
                .onAppear { store.syncLiveActivity() }
        }
        .onChange(of: scenePhase) { phase in
            if phase != .active { store.saveNow() }
            if phase == .active { store.syncLiveActivity() }
        }
    }
}

enum Tab: Hashable { case home, lift, cardio, fuel, progress }

struct RootView: View {
    @EnvironmentObject var store: AppStore
    @State private var tab: Tab = .home

    var body: some View {
        TabView(selection: $tab) {
            NavigationStack { HomeView(tab: $tab) }
                .tabItem { Label("Home", systemImage: "house.fill") }.tag(Tab.home)
            NavigationStack { LiftView() }
                .tabItem { Label("Lift", systemImage: "dumbbell.fill") }.tag(Tab.lift)
                .badge(store.state.active != nil ? Text("●") : nil)
            NavigationStack { CardioView() }
                .tabItem { Label("Cardio", systemImage: "figure.run") }.tag(Tab.cardio)
            NavigationStack { FuelView() }
                .tabItem { Label("Fuel", systemImage: "fork.knife") }.tag(Tab.fuel)
            NavigationStack { ProgressTabView() }
                .tabItem { Label("Progress", systemImage: "chart.line.uptrend.xyaxis") }.tag(Tab.progress)
        }
        .overlay(alignment: .top) {
            if let t = store.toast {
                Text(t)
                    .font(.subheadline.weight(.semibold))
                    .foregroundStyle(.white)
                    .padding(.horizontal, 16).padding(.vertical, 10)
                    .background(Capsule().fill(Color.black.opacity(0.85)))
                    .padding(.top, 8)
                    .transition(.move(edge: .top).combined(with: .opacity))
                    .onTapGesture { store.toast = nil }
            }
        }
        .animation(.spring(duration: 0.3), value: store.toast)
    }
}
