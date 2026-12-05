import Foundation

/// Pure logic ported from js/logic.js. Canonical storage is kg and km.
enum Logic {
    static let kgPerLb = 0.45359237
    static let kmPerMi = 1.609344

    static func uid() -> String {
        String(Int(Date().timeIntervalSince1970 * 1000), radix: 36) + String(UUID().uuidString.prefix(6)).lowercased()
    }

    // MARK: units
    static func toDisplayWeight(_ kg: Double, _ unit: WeightUnit) -> Double {
        unit == .lb ? (kg / kgPerLb * 10).rounded() / 10 : (kg * 100).rounded() / 100
    }
    static func fromDisplayWeight(_ v: Double, _ unit: WeightUnit) -> Double {
        unit == .lb ? v * kgPerLb : v
    }
    static func toDisplayDistance(_ km: Double, _ unit: DistUnit) -> Double {
        ((unit == .mi ? km / kmPerMi : km) * 100).rounded() / 100
    }
    static func fromDisplayDistance(_ v: Double, _ unit: DistUnit) -> Double {
        unit == .mi ? v * kmPerMi : v
    }
    static func fmt(_ n: Double, _ maxDp: Int = 1) -> String {
        guard n.isFinite else { return "0" }
        let f = pow(10.0, Double(maxDp))
        let r = (n * f).rounded() / f
        if r == r.rounded() { return String(Int(r)) }
        return String(r)
    }
    static func weightText(_ kg: Double, _ unit: WeightUnit) -> String {
        fmt(toDisplayWeight(kg, unit), unit == .lb ? 1 : 2) + " " + unit.rawValue
    }
    static func volumeText(_ kg: Double, _ unit: WeightUnit) -> String {
        let v = toDisplayWeight(kg, unit)
        if v >= 10000 { return fmt(v / 1000, 1) + "k " + unit.rawValue }
        return fmt(v, 0) + " " + unit.rawValue
    }

    // MARK: clocks
    static func clockText(_ sec: Double) -> String {
        let total = max(0, Int(sec))
        let h = total / 3600, m = (total % 3600) / 60, s = total % 60
        return h > 0 ? String(format: "%d:%02d:%02d", h, m, s) : String(format: "%d:%02d", m, s)
    }
    static func durationWords(_ sec: Int) -> String {
        let sec = max(0, sec)
        if sec < 60 { return "\(sec)s" }
        let totalMin = Int((Double(sec) / 60).rounded())
        let h = totalMin / 60, m = totalMin % 60
        if h > 0 && m > 0 { return "\(h)h \(m)m" }
        if h > 0 { return "\(h)h" }
        return "\(m)m"
    }
    /// Accepts "h:mm:ss", "mm:ss" or plain minutes. Returns seconds or nil.
    static func parseDuration(_ str: String) -> Int? {
        let s = str.trimmingCharacters(in: .whitespaces)
        if s.isEmpty { return nil }
        if let mins = Double(s), !s.contains(":") { return Int((mins * 60).rounded()) }
        let parts = s.split(separator: ":", omittingEmptySubsequences: false).map { Int($0) }
        guard parts.count == 2 || parts.count == 3, parts.allSatisfy({ $0 != nil }) else { return nil }
        let n = parts.map { $0! }
        if n.count == 2 { return n[1] > 59 ? nil : n[0] * 60 + n[1] }
        return (n[1] > 59 || n[2] > 59) ? nil : n[0] * 3600 + n[1] * 60 + n[2]
    }
    static func hms(_ sec: Int) -> String {
        let s = max(0, sec)
        return String(format: "%d:%02d:%02d", s / 3600, (s % 3600) / 60, s % 60)
    }

    // MARK: strength
    static func e1rm(_ weight: Double, _ reps: Int) -> Double {
        if weight <= 0 || reps <= 0 { return 0 }
        if reps == 1 { return weight }
        return weight * (1 + Double(min(reps, 30)) / 30)
    }
    static func workSets(_ ex: LoggedExercise) -> [LoggedSet] { ex.sets.filter { !$0.isWarmup && $0.reps > 0 } }
    static func volume(_ w: Workout) -> Double {
        w.exercises.reduce(0) { a, ex in a + workSets(ex).reduce(0) { $0 + $1.weight * Double($1.reps) } }
    }
    static func setCount(_ w: Workout) -> Int { w.exercises.reduce(0) { $0 + workSets($1).count } }

    struct Best { var weight = 0.0; var e1rm = 0.0; var reps = 0 }
    static func best(_ workouts: [Workout], _ exId: String) -> Best {
        var b = Best()
        for w in workouts { for ex in w.exercises where ex.exId == exId { for s in workSets(ex) {
            b.weight = max(b.weight, s.weight); b.e1rm = max(b.e1rm, e1rm(s.weight, s.reps)); b.reps = max(b.reps, s.reps)
        } } }
        return b
    }

    struct PR: Identifiable { let id = UUID(); let exId: String; let kind: String; let value: Double }
    /// Records broken by `w` compared to `prior` (which must not include w).
    static func findPRs(_ w: Workout, prior: [Workout]) -> [PR] {
        var prs: [PR] = []
        for ex in w.exercises {
            let sets = workSets(ex)
            if sets.isEmpty { continue }
            let hadHistory = prior.contains { $0.exercises.contains { $0.exId == ex.exId && !workSets($0).isEmpty } }
            if !hadHistory { continue }
            let before = best(prior, ex.exId)
            let bw = sets.map(\.weight).max() ?? 0
            let be = sets.map { e1rm($0.weight, $0.reps) }.max() ?? 0
            let br = sets.map(\.reps).max() ?? 0
            if bw > before.weight && bw > 0 { prs.append(PR(exId: ex.exId, kind: "weight", value: bw)) }
            if be > before.e1rm + 0.01 && be > 0 { prs.append(PR(exId: ex.exId, kind: "e1rm", value: be)) }
            if before.weight == 0 && bw == 0 && br > before.reps { prs.append(PR(exId: ex.exId, kind: "reps", value: Double(br))) }
        }
        return prs
    }
    /// Sets from the most recent session of an exercise, for the PREVIOUS column.
    static func previousSets(_ workouts: [Workout], _ exId: String) -> [LoggedSet] {
        for w in workouts.sorted(by: { $0.startedAt > $1.startedAt }) {
            if let ex = w.exercises.first(where: { $0.exId == exId && !$0.sets.isEmpty }) { return ex.sets }
        }
        return []
    }
    static func series(_ workouts: [Workout], _ exId: String) -> [(Date, Double)] {
        workouts.sorted { $0.startedAt < $1.startedAt }.compactMap { w in
            let b = w.exercises.filter { $0.exId == exId }.flatMap(workSets).map { e1rm($0.weight, $0.reps) }.max() ?? 0
            return b > 0 ? (w.startedAt, b) : nil
        }
    }

    // MARK: bench ranks (looksmaxx tiers on plate milestones: 20 kg / 45 lb plates)
    struct BenchTier { let kg: Double; let lb: Double; let name: String; let line: String }
    static let benchIds = ["barbell-bench", "paused-bench"]
    /// PSL-style tiers ranked on bench e1RM, pinned to plate milestones (same ladder as the web app).
    static let benchTiers: [BenchTier] = [
        BenchTier(kg: 0, lb: 0, name: "Sub5", line: "No bench logged yet (or under the bar plus a bit). Everyone asks \"what do you bench?\" Time to have an answer."),
        BenchTier(kg: 40, lb: 95, name: "LTN", line: "Low tier normie. The bar is moving. Every bench god started here."),
        BenchTier(kg: 60, lb: 135, name: "MTN", line: "Mid tier normie. One plate a side. You are officially a bencher."),
        BenchTier(kg: 80, lb: 185, name: "HTN", line: "High tier normie. Chest is filling the shirt and the bench queue is noticing."),
        BenchTier(kg: 100, lb: 225, name: "Chadlite", line: "Two plates. Chadlite bench. You are mogging most of the gym."),
        BenchTier(kg: 120, lb: 275, name: "Chad", line: "Two and a half plates. Full Chad. People ask you for a spot, not the other way round."),
        BenchTier(kg: 140, lb: 315, name: "Gigachad", line: "Three plates. The gym goes quiet when you unrack."),
        BenchTier(kg: 180, lb: 405, name: "True Adam", line: "Four plates. Peak of the PSL scale. Bench god status, nothing left to ascend to.")
    ]

    // MARK: ranks for every exercise (ported from js/logic.js)
    // Each lift gets the same eight tiers. Its ladder is the bench ladder times a strength scale
    // (how heavy that lift typically is next to a bench press), rounded to 2.5 kg / 5 lb.
    // Weighted dips and pull-ups count body weight plus added load. Pure bodyweight moves rank on reps.
    static let tierTags = ["Starting out", "Low tier normie", "Mid tier normie", "High tier normie", "Almost Chad", "Chad", "Gigachad", "Top of the PSL scale"]
    static let rankScale: [String: Double] = [
        "barbell-bench": 1, "paused-bench": 1, "machine-chest-press": 1, "incline-smith-press": 0.85, "cable-fly-low-high": 0.35, "pec-deck": 0.8,
        "db-incline-press": 0.38, "lat-pulldown": 0.85, "single-arm-pulldown": 0.4, "chest-supported-tbar": 0.9, "seated-cable-row": 0.9,
        "lat-pullover": 0.45, "kelso-shrug": 1, "barbell-row": 0.9, "deadlift": 1.8, "cable-lateral-raise": 0.12, "machine-lateral-raise": 0.4,
        "lean-away-lateral": 0.15, "reverse-pec-deck": 0.5, "machine-shoulder-press": 0.7, "ohp": 0.65, "bayesian-curl": 0.2, "preacher-curl": 0.4,
        "incline-db-curl": 0.18, "hammer-curl": 0.25, "reverse-curl": 0.4, "overhead-cable-ext": 0.4, "jm-press": 0.7, "triceps-pushdown": 0.45,
        "hack-squat": 1.4, "smith-squat": 1.3, "leg-press": 2.5, "bulgarian-split-squat": 0.35, "leg-extension": 0.8, "seated-leg-curl": 0.6,
        "lying-leg-curl": 0.5, "sldl": 1.2, "rdl": 1.3, "hip-thrust": 1.8, "hip-adduction": 0.8, "standing-calf-raise": 1.2, "seated-calf-raise": 0.8,
        "back-squat": 1.4, "cable-crunch": 0.6, "neck-flexion": 0.2, "neck-extension": 0.25
    ]
    static let bwScale: [String: Double] = ["weighted-dip": 1.2, "pull-up": 1]
    static let equipScale: [String: Double] = ["Barbell": 0.9, "Smith machine": 0.9, "Machine": 0.8, "Cable": 0.45, "Dumbbell": 0.3, "Plate": 0.2, "Kettlebell": 0.3]
    static let repLadder: [Double] = [0, 5, 10, 15, 20, 25, 35, 50]

    enum RankType { case load, bw, reps }
    static func rankModel(_ e: Exercise) -> (type: RankType, scale: Double) {
        if let s = bwScale[e.id] { return (.bw, s) }
        if let s = rankScale[e.id] { return (.load, s) }
        if e.equip == "Bodyweight" || (e.equip == "Other" && equipScale[e.equip] == nil) { return (.reps, 1) }
        return (.load, equipScale[e.equip] ?? 0.5)
    }
    /// Ladder thresholds in display units (kg, lb or reps).
    static func rankLadder(_ m: (type: RankType, scale: Double), _ unit: WeightUnit) -> (unit: String, at: [Double]) {
        if m.type == .reps { return ("reps", repLadder) }
        let step = unit == .lb ? 5.0 : 2.5
        let at = benchTiers.enumerated().map { i, t -> Double in
            i == 0 ? 0 : max(step * Double(i), ((unit == .lb ? t.lb : t.kg) * m.scale / step).rounded() * step)
        }
        return (unit.rawValue, at)
    }
    /// Best ranked value: e1RM in kg (load, or body weight + load for bw), or most reps.
    /// Sets over 15 reps are left out of e1RM because the formula overestimates them.
    static func exerciseBest(_ workouts: [Workout], _ e: Exercise, bodyKg: Double) -> (value: Double, weight: Double, reps: Int, date: Date?) {
        let m = rankModel(e)
        var best: (value: Double, weight: Double, reps: Int, date: Date?) = (0, 0, 0, nil)
        for w in workouts { for ex in w.exercises where ex.exId == e.id { for st in workSets(ex) {
            let r = st.reps, wt = st.weight
            var v = 0.0
            switch m.type {
            case .reps: v = Double(r)
            case .bw: v = r > 0 && r <= 15 ? e1rm((bodyKg > 0 ? bodyKg : 70) + wt, r) : 0
            case .load: v = r <= 15 && wt > 0 ? e1rm(wt, r) : 0
            }
            if v > best.value { best = (v, wt, r, w.startedAt) }
        } } }
        return best
    }
    static func exerciseRank(_ e: Exercise, bestValue: Double, unit: WeightUnit) -> RankInfo {
        let m = rankModel(e)
        let lad = rankLadder(m, unit)
        let v = m.type == .reps ? bestValue : (unit == .lb ? bestValue / kgPerLb : bestValue)
        var idx = 0
        for (i, a) in lad.at.enumerated() where v + 1e-9 >= a && (i == 0 || v > 0) { idx = i }
        let next: Int? = idx + 1 < lad.at.count ? idx + 1 : nil
        let nextAt = next.map { lad.at[$0] } ?? 0
        let toNext: Double = next == nil ? 0 : (m.type == .reps ? max(1, (nextAt - v).rounded(.up)) : max(0.1, ((nextAt - v) * 10).rounded() / 10))
        return RankInfo(index: idx, name: benchTiers[idx].name, line: tierTags[idx], next: next.map { benchTiers[$0].name },
                        nextAt: nextAt, toNext: toNext, unit: unit, unitLabel: lad.unit)
    }

    struct BenchBest { var e1rm = 0.0; var weight = 0.0; var reps = 0; var date: Date? = nil }
    /// Best bench e1RM from work sets of 12 reps or fewer.
    static func benchBest(_ workouts: [Workout]) -> BenchBest {
        var b = BenchBest()
        for w in workouts { for ex in w.exercises where benchIds.contains(ex.exId) { for s in workSets(ex) where s.reps <= 12 && s.weight > 0 {
            let e = e1rm(s.weight, s.reps)
            if e > b.e1rm { b = BenchBest(e1rm: e, weight: s.weight, reps: s.reps, date: w.startedAt) }
        } } }
        return b
    }
    struct RankInfo { let index: Int; let name: String; let line: String; let next: String?; let nextAt: Double; let toNext: Double; let unit: WeightUnit; var unitLabel: String = "" }
    static func benchRank(_ e1rmKg: Double, _ unit: WeightUnit) -> RankInfo {
        let v = unit == .lb ? e1rmKg / kgPerLb : e1rmKg
        var idx = 0
        for (i, t) in benchTiers.enumerated() {
            let at = unit == .lb ? t.lb : t.kg
            if v + 1e-9 >= at && (i == 0 || v > 0) { idx = i }
        }
        let t = benchTiers[idx]
        let next = idx + 1 < benchTiers.count ? benchTiers[idx + 1] : nil
        let nextAt = next.map { unit == .lb ? $0.lb : $0.kg } ?? 0
        return RankInfo(index: idx, name: t.name, line: t.line, next: next?.name, nextAt: nextAt,
                        toNext: next == nil ? 0 : max(0.1, ((nextAt - v) * 10).rounded() / 10), unit: unit, unitLabel: unit.rawValue)
    }

    // MARK: dates
    static func dateKey(_ d: Date) -> String {
        let c = Calendar.current.dateComponents([.year, .month, .day], from: d)
        return String(format: "%04d-%02d-%02d", c.year ?? 0, c.month ?? 0, c.day ?? 0)
    }
    static func parseDateKey(_ key: String) -> Date? {
        let p = key.split(separator: "-").compactMap { Int($0) }
        guard p.count == 3 else { return nil }
        return Calendar.current.date(from: DateComponents(year: p[0], month: p[1], day: p[2]))
    }
    static func startOfWeek(_ d: Date) -> Date {
        var cal = Calendar.current
        cal.firstWeekday = 2
        return cal.dateInterval(of: .weekOfYear, for: d)?.start ?? Calendar.current.startOfDay(for: d)
    }
    static func streakDays(_ dates: [Date], now: Date = Date()) -> Int {
        let days = Set(dates.map(dateKey))
        let cal = Calendar.current
        var cur = cal.startOfDay(for: now)
        if !days.contains(dateKey(cur)) { cur = cal.date(byAdding: .day, value: -1, to: cur)! }
        var n = 0
        while days.contains(dateKey(cur)) { n += 1; cur = cal.date(byAdding: .day, value: -1, to: cur)! }
        return n
    }
    static func weeklyVolume(_ workouts: [Workout], weeks: Int, now: Date = Date()) -> [(Date, Double)] {
        let start = startOfWeek(now)
        let cal = Calendar.current
        var out: [(Date, Double)] = (0..<weeks).reversed().map { (cal.date(byAdding: .day, value: -7 * $0, to: start)!, 0) }
        for w in workouts {
            let ws = startOfWeek(w.startedAt)
            if let i = out.firstIndex(where: { $0.0 == ws }) { out[i].1 += volume(w) }
        }
        return out
    }

    // MARK: cardio
    struct CardioType: Identifiable { let id: String; let name: String; let met: Double; let distance: Bool; let symbol: String }
    static let cardioTypes: [CardioType] = [
        CardioType(id: "run", name: "Run", met: 9.8, distance: true, symbol: "figure.run"),
        CardioType(id: "walk", name: "Walk", met: 3.5, distance: true, symbol: "figure.walk"),
        CardioType(id: "cycle", name: "Cycling", met: 7.5, distance: true, symbol: "figure.outdoor.cycle"),
        CardioType(id: "swim", name: "Swim", met: 7.0, distance: true, symbol: "figure.pool.swim"),
        CardioType(id: "row", name: "Rowing", met: 7.0, distance: true, symbol: "figure.rower"),
        CardioType(id: "elliptical", name: "Elliptical", met: 5.0, distance: true, symbol: "figure.elliptical"),
        CardioType(id: "stairs", name: "Stair climber", met: 9.0, distance: false, symbol: "figure.stair.stepper"),
        CardioType(id: "hiit", name: "HIIT", met: 8.0, distance: false, symbol: "figure.highintensity.intervaltraining"),
        CardioType(id: "skip", name: "Skipping rope", met: 11.0, distance: false, symbol: "figure.jumprope"),
        CardioType(id: "sport", name: "Sport (cricket, football...)", met: 7.0, distance: false, symbol: "figure.cricket"),
        CardioType(id: "other", name: "Other", met: 5.0, distance: false, symbol: "heart")
    ]
    static func cardioType(_ id: String) -> CardioType { cardioTypes.first { $0.id == id } ?? cardioTypes.last! }
    static func cardioMet(_ typeId: String, sec: Int, km: Double) -> Double {
        let t = cardioType(typeId)
        let hours = Double(sec) / 3600
        guard hours > 0, km > 0 else { return t.met }
        let kmh = km / hours
        switch typeId {
        case "run":
            if kmh < 8 { return 8.3 }; if kmh < 9.7 { return 9.8 }; if kmh < 11.3 { return 11.0 }
            if kmh < 12.9 { return 11.8 }; if kmh < 14.5 { return 12.8 }; return 14.5
        case "walk":
            if kmh < 3.2 { return 2.8 }; if kmh < 4.8 { return 3.5 }; if kmh < 5.6 { return 4.3 }; if kmh < 6.4 { return 5.0 }; return 7.0
        case "cycle":
            if kmh < 16 { return 4.0 }; if kmh < 19 { return 6.8 }; if kmh < 22.5 { return 8.0 }; if kmh < 25.7 { return 10.0 }; return 12.0
        default: return t.met
        }
    }
    static func cardioCalories(_ typeId: String, sec: Int, km: Double, bodyKg: Double) -> Double {
        let kg = bodyKg > 0 ? bodyKg : 70
        guard sec > 0 else { return 0 }
        return (cardioMet(typeId, sec: sec, km: km) * kg * Double(sec) / 3600).rounded()
    }
    static func paceText(sec: Int, dist: Double) -> String {
        guard sec > 0, dist > 0 else { return "-" }
        let p = Double(sec) / dist
        var m = Int(p / 60), s = Int((p.truncatingRemainder(dividingBy: 60)).rounded())
        if s == 60 { m += 1; s = 0 }
        return String(format: "%d:%02d", m, s)
    }

    // MARK: nutrition
    static func macroKcal(_ p: Double, _ c: Double, _ f: Double) -> Double { 4 * p + 4 * c + 9 * f }
    struct Totals { var kcal = 0.0, protein = 0.0, carbs = 0.0, fat = 0.0, fiber = 0.0 }
    static func sum(_ items: [FoodItem]) -> Totals {
        items.reduce(into: Totals()) { t, it in
            let k = it.mult > 0 ? it.mult : 1
            t.kcal += it.kcal * k; t.protein += it.protein * k; t.carbs += it.carbs * k; t.fat += it.fat * k; t.fiber += it.fiber * k
        }
    }
    static func dayTotals(_ foods: [FoodEntry], _ key: String) -> Totals {
        foods.filter { $0.day == key }.reduce(into: Totals()) { t, f in
            let s = sum(f.items)
            t.kcal += s.kcal; t.protein += s.protein; t.carbs += s.carbs; t.fat += s.fat; t.fiber += s.fiber
        }
    }
    static let activity: [(String, String, Double)] = [
        ("sedentary", "Sedentary", 1.2), ("light", "Light (1-2 days)", 1.375), ("moderate", "Moderate (3-4 days)", 1.55),
        ("active", "Active (5-6 days)", 1.725), ("athlete", "Athlete (2x a day)", 1.9)
    ]
    /// Mifflin-St Jeor targets.
    static func targets(_ p: Profile, kg: Double) -> Targets {
        let base = 10 * kg + 6.25 * p.cm - 5 * Double(p.age)
        let bmr = p.sex == "female" ? base - 161 : base + 5
        let tdee = bmr * (activity.first { $0.0 == p.activity }?.2 ?? 1.55)
        let adj = p.goal == "cut" ? -0.2 : p.goal == "bulk" ? 0.1 : 0
        let kcal = (tdee * (1 + adj) / 10).rounded() * 10
        let protein = (kg * (p.goal == "cut" ? 2.2 : 1.8)).rounded()
        let fat = (kcal * 0.25 / 9).rounded()
        let carbs = max(0, ((kcal - protein * 4 - fat * 9) / 4).rounded())
        return Targets(kcal: kcal, protein: protein, carbs: carbs, fat: fat)
    }
}
