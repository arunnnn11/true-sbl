import SwiftUI

/// First-run pop-up (and Settings entry) that links Apple Health / Fitness.
struct HealthConnectSheet: View {
    @EnvironmentObject var store: AppStore
    @ObservedObject var health = HealthSync.shared
    @Environment(\.dismiss) private var dismiss
    @State private var working = false

    var body: some View {
        VStack(spacing: 0) {
            ScrollView {
                VStack(alignment: .leading, spacing: 22) {
                    HStack(spacing: 14) {
                        BrandMark(size: 44)
                        Image(systemName: "plus").font(.title3.weight(.light)).foregroundStyle(Color.muted)
                        ZStack {
                            RoundedRectangle(cornerRadius: 12).fill(Color.white)
                            Image(systemName: "heart.fill").font(.system(size: 24)).foregroundStyle(Color(hex: 0xFF2D55))
                        }
                        .frame(width: 48, height: 48)
                    }
                    .padding(.top, 28)
                    VStack(alignment: .leading, spacing: 8) {
                        Text("Link Apple Health").font(.largeTitle.weight(.semibold)).fontDesign(.serif)
                        Text("Your Apple Watch and Fitness data flows into True SBL on its own. No double logging.")
                            .font(.body).foregroundStyle(Color.muted)
                    }
                    VStack(alignment: .leading, spacing: 16) {
                        row("figure.run", "Workouts become cardio", "Runs, walks, rides, swims and HIIT from Fitness land in your cardio log with time, distance, calories and heart rate.")
                        row("scalemass", "Body weight stays current", "Weigh-ins from your smart scale update your calorie targets and rank ratios.")
                        row("flame", "Today at a glance", "Steps, active energy, exercise minutes and heart rate on the Home screen.")
                        row("arrow.triangle.2.circlepath", "Your lifts count in Fitness", "Finished True SBL sessions, cardio and weigh-ins are saved to Health, so they close your rings.")
                    }
                    Text("You choose exactly what to share on the next screen. Data stays on your iPhone; True SBL has no servers.")
                        .font(.footnote).foregroundStyle(Color.muted)
                    if let err = health.lastError {
                        Text(err).font(.footnote).foregroundStyle(Color.danger)
                    }
                }
                .padding(.horizontal, 24)
            }
            VStack(spacing: 10) {
                Button {
                    Task {
                        working = true
                        if await health.connect() {
                            store.state.settings.healthEnabled = true
                            await health.syncNow(store)
                            store.say("Apple Health linked. We are so back.")
                            dismiss()
                        }
                        working = false
                    }
                } label: {
                    HStack { if working { SwiftUI.ProgressView().tint(Color.accentInk) }; Text("Connect Apple Health") }
                        .frame(maxWidth: .infinity).padding(.vertical, 6)
                }
                .buttonStyle(PrimaryButtonStyle())
                .disabled(working)
                Button("Not now") { dismiss() }
                    .font(.subheadline).foregroundStyle(Color.muted).padding(.vertical, 6)
                Text("You can link it later in Settings.").font(.caption2).foregroundStyle(Color.muted)
            }
            .padding(.horizontal, 24).padding(.bottom, 16)
        }
        .background(Color.chalk.ignoresSafeArea())
    }

    func row(_ icon: String, _ title: String, _ text: String) -> some View {
        HStack(alignment: .top, spacing: 14) {
            Image(systemName: icon).font(.system(size: 18, weight: .light)).foregroundStyle(Color.plate)
                .frame(width: 36, height: 36)
                .overlay(Circle().stroke(Color.line, lineWidth: 1))
            VStack(alignment: .leading, spacing: 2) {
                Text(title).font(.subheadline.weight(.semibold))
                Text(text).font(.caption).foregroundStyle(Color.muted)
            }
        }
    }
}

/// Home card with today's Apple Health numbers.
struct HealthTodayCard: View {
    @EnvironmentObject var store: AppStore
    @ObservedObject var health = HealthSync.shared

    var body: some View {
        if store.state.settings.healthEnabled {
            let t = health.today
            Card {
                HStack {
                    Label("Apple Health today", systemImage: "heart.fill").font(.subheadline.weight(.semibold))
                    Spacer()
                    if health.syncing { SwiftUI.ProgressView().controlSize(.small) }
                }
                HStack(spacing: 10) {
                    StatTile(value: t.steps > 0 ? "\(Int(t.steps).formatted())" : "-", label: "steps")
                    StatTile(value: t.activeKcal > 0 ? "\(Int(t.activeKcal))" : "-", label: "active kcal")
                    StatTile(value: t.avgHR > 0 ? "\(Int(t.avgHR))" : "-", label: "avg bpm")
                }
                Text(line(t)).font(.caption).foregroundStyle(Color.muted)
            }
            .task { await health.refreshToday() }
        }
    }

    func line(_ t: HealthSync.Today) -> String {
        if t.steps == 0 && t.activeKcal == 0 { return "Nothing from Health yet today. Wear the watch, collect the data." }
        var s = "\(Int(t.exerciseMin)) exercise minutes."
        if t.restingHR > 0 { s += " Resting heart rate \(Int(t.restingHR)) bpm." }
        if t.steps >= 10000 { s += " 10k steps locked in. Cardiomaxxing." }
        return s
    }
}

/// Settings section for the Apple Health link.
struct HealthSettingsSection: View {
    @EnvironmentObject var store: AppStore
    @ObservedObject var health = HealthSync.shared
    @State private var showConnect = false

    var body: some View {
        Section {
            if !health.isAvailable {
                Text("Apple Health is not available on this device.").foregroundStyle(Color.muted)
            } else if store.state.settings.healthEnabled {
                Toggle("Save True SBL sessions to Health", isOn: $store.state.settings.healthWrite)
                Button {
                    Task { await health.syncNow(store) }
                } label: {
                    HStack { Text("Sync now"); Spacer(); if health.syncing { SwiftUI.ProgressView() } }
                }
                if let d = store.state.settings.healthLastSync {
                    LabeledContent("Last sync", value: d.formatted(date: .abbreviated, time: .shortened))
                }
                Button("Unlink Apple Health", role: .destructive) { store.state.settings.healthEnabled = false }
            } else {
                Button { showConnect = true } label: { Label("Link Apple Health", systemImage: "heart.fill") }
            }
            if let err = health.lastError { Text(err).font(.caption).foregroundStyle(Color.danger) }
        } header: { Text("Apple Health & Fitness") } footer: {
            Text("Imports workouts as cardio, body weight, steps, energy and heart rate whenever you open the app. To change what is shared, open the Health app > your profile > Apps > True SBL.")
        }
        .sheet(isPresented: $showConnect) { HealthConnectSheet() }
    }
}
