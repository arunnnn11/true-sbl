import SwiftUI
import UniformTypeIdentifiers

struct SettingsView: View {
    @EnvironmentObject var store: AppStore
    @Environment(\.dismiss) private var dismiss
    @State private var apiKey = ""
    @State private var showKey = false
    @State private var importing = false
    @State private var confirmReset = false
    @State private var exportURL: URL? = nil
    @AppStorage(AppTheme.storageKey) private var theme = AppTheme.mono.rawValue

    var body: some View {
        NavigationStack {
            Form {
                Section("Theme") {
                    Picker("Theme", selection: $theme) {
                        ForEach(AppTheme.allCases) { t in Text(t.label).tag(t.rawValue) }
                    }
                    .pickerStyle(.segmented)
                    Text("Monochrome is black, white and grey. Navy & Ice matches the night mountain on the rank path.")
                        .font(.caption).foregroundStyle(Color.muted)
                }
                Section("Units") {
                    Picker("Weight", selection: $store.state.settings.unit) { ForEach(WeightUnit.allCases) { Text($0.rawValue).tag($0) } }
                    Picker("Distance", selection: $store.state.settings.dist) { ForEach(DistUnit.allCases) { Text($0.rawValue).tag($0) } }
                }
                Section("Training") {
                    Picker("Default rest", selection: $store.state.settings.restSec) {
                        ForEach([60, 90, 120, 150, 180, 240], id: \.self) { Text(Logic.clockText(Double($0))).tag($0) }
                    }
                    Toggle("Show SBL exercises only in picker", isOn: $store.state.settings.sblOnly)
                    Toggle("Lock-screen workout card", isOn: Binding(
                        get: { store.state.settings.liveActivity },
                        set: { store.state.settings.liveActivity = $0; store.syncLiveActivity() }))
                    Toggle("Rest-over alert", isOn: $store.state.settings.restAlerts)
                    if !LiveActivityManager.shared.isAvailable {
                        Text("Live Activities are off for True SBL. Turn them on in iOS Settings > True SBL.").font(.caption).foregroundStyle(Color.plate)
                    }
                }
                Section("Body and targets") {
                    LabeledContent("Body weight (\(store.unit.rawValue))") {
                        NumberField(placeholder: "70", value: Binding(
                            get: { Logic.toDisplayWeight(store.state.settings.bodyKg, store.unit) },
                            set: { if let v = $0, v > 0 { store.state.settings.bodyKg = Logic.fromDisplayWeight(v, store.unit) } }))
                            .multilineTextAlignment(.trailing)
                    }
                    Picker("Sex", selection: $store.state.settings.profile.sex) { Text("Male").tag("male"); Text("Female").tag("female") }
                    Stepper("Age \(store.state.settings.profile.age)", value: $store.state.settings.profile.age, in: 13...90)
                    Stepper("Height \(Int(store.state.settings.profile.cm)) cm", value: $store.state.settings.profile.cm, in: 120...230)
                    Picker("Activity", selection: $store.state.settings.profile.activity) {
                        ForEach(Logic.activity, id: \.0) { Text($0.1).tag($0.0) }
                    }
                    Picker("Goal", selection: $store.state.settings.profile.goal) {
                        Text("Cut (lean out)").tag("cut"); Text("Recomp").tag("recomp"); Text("Bulk (bench bulk)").tag("bulk")
                    }
                    Button("Calculate targets from profile") {
                        store.state.settings.targets = Logic.targets(store.state.settings.profile, kg: store.state.settings.bodyKg)
                        store.say("Targets updated.")
                    }
                    macro("Calories", \.kcal, "kcal")
                    macro("Protein", \.protein, "g")
                    macro("Carbs", \.carbs, "g")
                    macro("Fat", \.fat, "g")
                }
                HealthSettingsSection()
                Section {
                    HStack {
                        Group {
                            if showKey { TextField("sk-ant-...", text: $apiKey) } else { SecureField("sk-ant-...", text: $apiKey) }
                        }
                        .textInputAutocapitalization(.never).autocorrectionDisabled()
                        Button { showKey.toggle() } label: { Image(systemName: showKey ? "eye.slash" : "eye") }.buttonStyle(.borderless)
                    }
                    Button("Save key") { Keychain.set(apiKey); store.say(apiKey.isEmpty ? "Key removed." : "Key saved to Keychain.") }
                    Link("Get a key at console.anthropic.com", destination: URL(string: "https://console.anthropic.com/settings/keys")!)
                } header: { Text("AI food scan (Claude API)") } footer: {
                    Text("Uses \(FoodAI.model). The key stays in this phone's Keychain and is only sent to api.anthropic.com. Scans are billed to your Anthropic account.")
                }
                Section("Your data") {
                    if let url = exportURL {
                        ShareLink(item: url) { Label("Share backup file", systemImage: "square.and.arrow.up") }
                    } else {
                        Button { makeExport() } label: { Label("Export backup (JSON)", systemImage: "square.and.arrow.up") }
                    }
                    Button { importing = true } label: { Label("Import backup", systemImage: "square.and.arrow.down") }
                    Button("Restore SBL preset routines") { store.restorePresets() }
                    Button("Erase all data", role: .destructive) { confirmReset = true }
                }
                Section {
                    Text("True SBL \(Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? "") · Works offline. Everything is stored on this phone.")
                        .font(.caption).foregroundStyle(Color.muted)
                }
            }
            .screenBackground()
            .navigationTitle("Settings")
            .toolbar { ToolbarItem(placement: .confirmationAction) { Button("Done") { dismiss() } } }
            .onAppear { apiKey = Keychain.get() }
            .fileImporter(isPresented: $importing, allowedContentTypes: [.json]) { res in
                guard case .success(let url) = res else { return }
                let ok = url.startAccessingSecurityScopedResource()
                defer { if ok { url.stopAccessingSecurityScopedResource() } }
                if let d = try? Data(contentsOf: url), store.importData(d) { store.say("Backup imported.") } else { store.say("That file is not a True SBL backup.") }
            }
            .alert("Erase everything?", isPresented: $confirmReset) {
                Button("Erase", role: .destructive) { LiveActivityManager.shared.end(); store.state = AppState(); store.saveNow() }
                Button("Cancel", role: .cancel) {}
            } message: { Text("Workouts, cardio, food and settings on this phone will be deleted. Export a backup first.") }
        }
    }

    func macro(_ label: String, _ kp: WritableKeyPath<Targets, Double>, _ unit: String) -> some View {
        LabeledContent("\(label) (\(unit))") {
            NumberField(placeholder: "0", value: Binding(
                get: { store.state.settings.targets[keyPath: kp] },
                set: { if let v = $0 { store.state.settings.targets[keyPath: kp] = v } }), decimals: false)
                .multilineTextAlignment(.trailing)
        }
    }

    func makeExport() {
        guard let d = store.exportData() else { return }
        let url = FileManager.default.temporaryDirectory.appendingPathComponent("true-sbl-backup-\(Logic.dateKey(Date())).json")
        try? d.write(to: url)
        exportURL = url
    }
}
