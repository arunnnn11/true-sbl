import SwiftUI

@main
struct TrueSBLApp: App {
    @StateObject private var store = AppStore.shared
    @Environment(\.scenePhase) private var scenePhase
    @AppStorage(AppTheme.storageKey) private var theme = AppTheme.mono.rawValue

    var body: some Scene {
        WindowGroup {
            RootView()
                .environmentObject(store)
                .tint(.plate)
                .preferredColorScheme(.dark)
                .id(theme)   // rebuild every view so the new palette applies everywhere
                .onAppear { store.syncLiveActivity() }
                .onChange(of: theme) { _ in store.syncLiveActivity() }
        }
        .onChange(of: scenePhase) { phase in
            if phase != .active { store.saveNow() }
            if phase == .active {
                store.syncLiveActivity()
                Task { await HealthSync.shared.syncNow(store) }
            }
        }
    }
}

enum Tab: Hashable { case home, lift, cardio, fuel, progress }

struct RootView: View {
    @EnvironmentObject var store: AppStore
    @State private var tab: Tab = .home
    @AppStorage("truesbl.healthPromptShown") private var healthPromptShown = false
    @State private var showHealthPrompt = false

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
                    .foregroundStyle(Color.iron)
                    .padding(.horizontal, 16).padding(.vertical, 10)
                    .background(Capsule().fill(Color.card))
                    .overlay(Capsule().stroke(Color.line))
                    .padding(.top, 8)
                    .transition(.move(edge: .top).combined(with: .opacity))
                    .onTapGesture { store.toast = nil }
            }
        }
        .animation(.spring(duration: 0.3), value: store.toast)
        .sheet(isPresented: $showHealthPrompt) { HealthConnectSheet().presentationDetents([.large]) }
        .task {
            // First launch: offer the Apple Health link once.
            if !healthPromptShown && HealthSync.shared.isAvailable && !store.state.settings.healthEnabled {
                try? await Task.sleep(nanoseconds: 700_000_000)
                showHealthPrompt = true
                healthPromptShown = true
            }
        }
    }
}
