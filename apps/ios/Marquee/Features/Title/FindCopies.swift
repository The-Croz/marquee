import MarqueeKit
import SwiftUI

/// What to look for: a movie, a whole season, or one episode.
struct FindCopiesTarget: Identifiable, Hashable {
    var season: Int?
    var episode: Int?
    var id: String { "\(season ?? -1)-\(episode ?? -1)" }
}

/// How the list is ordered. "Best first" is Marquee's own order: quality first, then points.
enum CopySort: String, CaseIterable, Identifiable {
    case best, points, sharing, big, small, new
    var id: String { rawValue }
    var title: String {
        switch self {
        case .best: "Best first"
        case .points: "Most points"
        case .sharing: "Most people sharing"
        case .big: "Biggest"
        case .small: "Smallest"
        case .new: "Newest"
        }
    }

    func apply(_ list: [CopyView]) -> [CopyView] {
        let key: (CopyView) -> Double
        switch self {
        case .best: return list
        case .points: key = { -$0.score }
        case .sharing: key = { -Double($0.seeders ?? -1) }
        case .big: key = { -($0.sizeBytes ?? -1) }
        case .small: key = { $0.sizeBytes ?? .infinity }
        case .new: key = { -($0.publishedAt ?? -1) }
        }
        // Stable: ties keep Marquee's order.
        return list.enumerated().sorted { a, b in
            let (x, y) = (key(a.element), key(b.element))
            return x == y ? a.offset < b.offset : x < y
        }.map(\.element)
    }
}

/// The search and sending, shared by the list and a release's details.
@Observable @MainActor
final class FindCopiesModel {
    var season: Int
    var episode: Int?
    private(set) var result: CopiesResult?
    private(set) var searching = false
    private(set) var startedAt = Date()
    /// Sources still being asked while a search runs.
    private(set) var pending: [String] = []
    private var finished = false
    var problem: String?
    var sending: String?
    var sent: [String: String] = [:]
    var confirm: CopyView?

    init(season: Int, episode: Int?) {
        self.season = season
        self.episode = episode
    }

    struct SearchBody: Encodable { var season: Int; var episode: Int? }
    struct SendBody: Encodable { var searchId: String; var copyId: String; var anyway: Bool? }

    /// Searches every Source, showing copies as each one answers (a live search).
    func search(_ app: AppModel, title: TitleModel) async {
        searching = true
        startedAt = Date()
        problem = nil
        pending = []
        result = nil
        sent = [:]
        finished = false
        let path = "\(title.base)/search/live"
        let onEvent: @Sendable (SSEParser.Event) -> Void = { [weak self] event in
            guard let data = event.data.data(using: .utf8) else { return }
            if event.name == "progress", let step = try? JSONDecoder().decode(LiveSearchStep.self, from: data) {
                Task { @MainActor in self?.apply(step) }
            } else if event.name == "problem", let p = try? JSONDecoder().decode(Problem.self, from: data) {
                Task { @MainActor in self?.problem = p.message }
            }
        }
        do {
            if title.route.kind == .movie {
                try await app.client.postStream(path, body: EmptyBody(), onEvent: onEvent)
            } else {
                try await app.client.postStream(path, body: SearchBody(season: season, episode: episode), onEvent: onEvent)
            }
        } catch {
            if case .signedOut = error { app.handle(error); return }
            if case .cancelled = error { return }
            problem = error.fullText
        }
        // Queued after the steps above, so a stream that dropped early still stops the spinner.
        Task { @MainActor in if !self.finished { self.searching = false; self.pending = [] } }
    }

    private struct Problem: Decodable { var message: String }

    private func apply(_ step: LiveSearchStep) {
        result = step.result
        pending = step.pending
        searching = !step.done
        if step.done { finished = true }
    }

    /// Straight to the downloader when Marquee would pick it; otherwise asks first.
    func download(_ c: CopyView, app: AppModel, title: TitleModel, anyway: Bool = false) async {
        guard let result, let id = c.id else { return }
        if !anyway && !(c.accepted && (c.vsYours?.better ?? true)) {
            confirm = c
            return
        }
        sending = id
        defer { sending = nil }
        do {
            let answer: SendResult = try await app.client.send("POST", "/api/downloads", body: SendBody(searchId: result.searchId, copyId: id, anyway: anyway ? true : nil))
            sent[id] = answer.message
            await title.load(app)
        } catch {
            if case .signedOut = error { app.handle(error); return }
            problem = error.fullText
        }
    }
}

/// Find copies: searches every Source while you watch, shows what Marquee would pick and why,
/// and downloads only the one you choose.
struct FindCopiesSheet: View {
    let title: TitleModel
    @Environment(AppModel.self) private var app
    @Environment(\.dismiss) private var dismiss
    @State private var model: FindCopiesModel
    @State private var sort: CopySort = .best
    @State private var every = false

    init(title: TitleModel, target: FindCopiesTarget) {
        self.title = title
        let seasons = title.show.value?.seasons.map(\.season) ?? []
        let season = target.season ?? seasons.filter { $0 != 0 }.last ?? seasons.last ?? 1
        _model = State(initialValue: FindCopiesModel(season: season, episode: target.episode))
    }

    private var isShow: Bool { title.route.kind == .show }
    private var seasons: [SeasonView] { title.show.value?.seasons ?? [] }

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 14) {
                    choices
                    if model.searching {
                        searchingLine
                    } else if let problem = model.problem {
                        MessageView(title: problem, detail: "", actionTitle: "Try again") { Task { await model.search(app, title: title) } }
                    }
                    if let r = model.result { results(r) }
                }
                .padding(16)
            }
            .background(.ink)
            .navigationTitle("Find copies")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Done") { dismiss() } }
                ToolbarItem(placement: .primaryAction) {
                    Button("Search again", systemImage: "arrow.clockwise") { Task { await model.search(app, title: title) } }
                        .disabled(model.searching)
                }
            }
            .navigationDestination(for: CopyView.self) { c in ReleaseDetailView(copy: c, model: model, title: title) }
            .task { if model.result == nil { await model.search(app, title: title) } }
            .confirmationDialog(
                "Download a copy Marquee wouldn't pick?",
                isPresented: Binding(get: { model.confirm != nil }, set: { if !$0 { model.confirm = nil } }),
                titleVisibility: .visible,
                presenting: model.confirm
            ) { c in
                Button("Download anyway") { Task { await model.download(c, app: app, title: title, anyway: true) } }
                Button("Cancel", role: .cancel) {}
            } message: { c in
                Text(c.rejections.first?.message ?? c.vsYours?.message ?? "It isn't better than what you have.")
            }
        }
        .presentationBackground(Color(hex: 0x0E1117))
    }

    // MARK: What to search

    private var choices: some View {
        VStack(alignment: .leading, spacing: 10) {
            Text(title.info?.title ?? "").font(.titleDisplay(28)).foregroundStyle(.textPrimary).lineLimit(2)
            HStack(spacing: 8) {
                if isShow {
                    Menu {
                        ForEach(seasons) { s in
                            Button(s.season == 0 ? "Specials" : "Season \(s.season)") { pick(season: s.season, episode: nil) }
                        }
                    } label: { pill(model.season == 0 ? "Specials" : "Season \(model.season)") }
                    Menu {
                        Button("Whole season") { pick(season: model.season, episode: nil) }
                        ForEach(seasons.first { $0.season == model.season }?.episodes ?? []) { e in
                            Button("Episode \(e.episode)\(e.title.map { " · \($0)" } ?? "")") { pick(season: model.season, episode: e.episode) }
                        }
                    } label: { pill(model.episode.map { "Episode \($0)" } ?? "Whole season") }
                }
                Menu {
                    Button("Let the rules choose") { Task { await title.setProfile(app, nil); await model.search(app, title: title) } }
                    ForEach(title.profiles) { p in
                        Button(p.name) { Task { await title.setProfile(app, p.key); await model.search(app, title: title) } }
                    }
                } label: { pill(model.result?.profile.name ?? title.profiles.first { $0.key == title.info?.profile }?.name ?? "Profile", icon: "slider.horizontal.3") }
            }
            Text("Nothing downloads until you choose a copy.").font(.caption).foregroundStyle(.dim)
        }
    }

    private func pick(season: Int, episode: Int?) {
        model.season = season
        model.episode = episode
        Task { await model.search(app, title: title) }
    }

    private func pill(_ text: String, icon: String = "chevron.up.chevron.down") -> some View {
        HStack(spacing: 6) {
            Text(text).lineLimit(1)
            Image(systemName: icon).font(.caption2)
        }
        .font(.footnote.weight(.semibold))
        .foregroundStyle(.textPrimary)
        .padding(.horizontal, 12)
        .frame(minHeight: 40)
        .background(Color.raised, in: Capsule())
        .overlay(Capsule().stroke(Color.lineStrong, lineWidth: 1))
    }

    /// While the Sources answer: a live count of seconds, so a slow site reads as working, not stuck.
    private var searchingLine: some View {
        VStack(alignment: .leading, spacing: 10) {
            TimelineView(.periodic(from: model.startedAt, by: 1)) { ctx in
                HStack(spacing: 10) {
                    ProgressView().tint(.amber)
                    Text("Searching… \(Int(ctx.date.timeIntervalSince(model.startedAt))) s").font(.subheadline).foregroundStyle(.soft)
                }
            }
            Text(model.pending.isEmpty ? "Copies show up as each site answers." : "Still asking \(model.pending.joined(separator: ", ")).")
                .font(.caption).foregroundStyle(.dim)
            if model.result == nil { ForEach(0..<3, id: \.self) { _ in Skeleton(height: 84) } }
        }
        .accessibilityElement(children: .combine)
    }

    // MARK: Results

    @ViewBuilder private func results(_ r: CopiesResult) -> some View {
        let accepted = r.copies.filter(\.accepted)
        let shown = sort.apply(every ? r.copies : accepted)
        let packs = sort.apply(r.copies.filter { $0.coversEpisode == true })
        let down = sort.apply(r.copies.filter { !$0.accepted && $0.coversEpisode != true })
        let bestId = accepted.first?.id

        sourcesSummary(r, accepted: accepted.count)
        if let yours = r.yours { StateLine(text: "You have \(yours.qualityLabel)", tone: .ready) }
        if r.copies.isEmpty {
            MessageView(title: "No Source had a copy.", detail: "Try again later, or add more Sources in Settings → Sources.")
        } else {
            HStack {
                Menu {
                    Picker("Sort", selection: $sort) { ForEach(CopySort.allCases) { Text($0.title).tag($0) } }
                } label: { pill(sort.title, icon: "arrow.up.arrow.down") }
                Spacer()
                if !down.isEmpty {
                    Toggle("Every copy", isOn: $every).toggleStyle(.button).font(.footnote.weight(.semibold)).tint(.amber)
                }
            }
            if accepted.isEmpty && !every {
                StateLine(text: "None of these suit \(r.profile.name). Turned-down copies are below, each with why.", tone: .needsYou)
            }
            ForEach(shown, id: \.self) { c in row(c, best: c.id == bestId) }
            if !every && !packs.isEmpty {
                Text("Whole seasons with this episode · \(packs.count)").font(.caption.weight(.semibold)).foregroundStyle(.dim).textCase(.uppercase).padding(.top, 8)
                ForEach(packs, id: \.self) { c in row(c, best: false) }
            }
            if !every && !down.isEmpty {
                Text("Turned down · \(down.count)").font(.caption.weight(.semibold)).foregroundStyle(.dim).textCase(.uppercase).padding(.top, 8)
                ForEach(down, id: \.self) { c in row(c, best: false) }
            }
        }
    }

    /// "23 copies from 5 Sources in 8.2 s", with each Source's answer one tap away.
    private func sourcesSummary(_ r: CopiesResult, accepted: Int) -> some View {
        let outcomes = r.sources ?? []
        let asked = outcomes.filter { $0.status == "searched" }.count
        let failed = outcomes.filter { $0.status == "failed" }
        let line = "\(r.copies.count) \(r.copies.count == 1 ? "copy" : "copies") from \(asked) \(asked == 1 ? "Source" : "Sources")" + (r.ms.map { String(format: " in %.1f s", $0 / 1000) } ?? "") + " · \(accepted) suit \(r.profile.name)"
        return DisclosureGroup {
            VStack(alignment: .leading, spacing: 6) {
                ForEach(outcomes) { o in
                    HStack(alignment: .firstTextBaseline) {
                        Image(systemName: o.status == "searched" ? "checkmark.circle.fill" : o.status == "failed" ? "exclamationmark.triangle.fill" : "minus.circle")
                            .foregroundStyle(o.status == "searched" ? Color.readyTeal : o.status == "failed" ? Color.warn : Color.dim)
                        VStack(alignment: .leading, spacing: 1) {
                            Text(o.name).font(.footnote.weight(.semibold)).foregroundStyle(.textPrimary)
                            Text(o.status == "searched" ? "\(o.results) found · \(String(format: "%.1f", o.ms / 1000)) s" : (o.message ?? (o.status == "failed" ? "Didn't answer" : "Not asked"))).font(.caption).foregroundStyle(.muted)
                        }
                    }
                    .accessibilityElement(children: .combine)
                }
            }
            .padding(.top, 6)
        } label: {
            VStack(alignment: .leading, spacing: 2) {
                Text(line).font(.footnote).foregroundStyle(.soft)
                if !failed.isEmpty { Text("\(failed.map(\.name).joined(separator: ", ")) didn't answer").font(.caption).foregroundStyle(.warn) }
            }
        }
        .tint(.soft)
    }

    private func row(_ c: CopyView, best: Bool) -> some View {
        NavigationLink(value: c) {
            VStack(alignment: .leading, spacing: 8) {
                HStack(alignment: .top) {
                    Badges(copy: c, best: best)
                    Spacer(minLength: 8)
                    Standing(copy: c, best: best)
                }
                Text(c.title).font(.caption.monospaced()).foregroundStyle(c.accepted ? Color.soft : Color.muted).lineLimit(3).multilineTextAlignment(.leading)
                Text(CopyFacts.line(c)).font(.caption).foregroundStyle(.muted)
                if c.coversEpisode == true {
                    StateLine(text: "Has this episode. Brings the whole season.", tone: .neutral)
                } else if !c.accepted, let why = c.rejections.first {
                    StateLine(text: why.message, tone: .needsYou)
                }
                if let v = c.vsYours { StateLine(text: v.message, tone: v.better ? .ready : .neutral) }
                if let id = c.id, let message = model.sent[id] {
                    StateLine(text: message, tone: .ready)
                } else {
                    HStack {
                        Button {
                            Task { await model.download(c, app: app, title: title, anyway: c.coversEpisode == true) }
                        } label: {
                            if model.sending == c.id { ProgressView().tint(best ? .amberInk : .amber) } else { Text(c.coversEpisode == true ? "Download season" : "Download") }
                        }
                        .font(.footnote.weight(.semibold))
                        .foregroundStyle(best ? Color.amberInk : Color.textPrimary)
                        .padding(.horizontal, 16).frame(minHeight: 40)
                        .background(best ? Color.amber : Color.raised, in: Capsule())
                        .disabled(model.sending != nil)
                        .accessibilityIdentifier("download-\(c.id ?? "x")")
                        Spacer()
                        Text("Details").font(.footnote).foregroundStyle(.amber)
                        Image(systemName: "chevron.right").font(.caption).foregroundStyle(.dim)
                    }
                }
            }
            .padding(12)
            .background(best ? Color.raised : Color.panel, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
            .overlay(RoundedRectangle(cornerRadius: 14, style: .continuous).stroke(best ? Color.amber.opacity(0.7) : Color.line, lineWidth: 1))
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
    }
}

/// Where a copy stands, in plain words: "#1 · Top quality", not raw points.
struct Standing: View {
    let copy: CopyView
    var best = false

    var body: some View {
        VStack(alignment: .trailing, spacing: 1) {
            if copy.accepted, let rank = copy.rank {
                Text("#\(rank)").font(.headline.monospacedDigit()).foregroundStyle(best ? Color.amber : Color.textPrimary)
                Text(copy.grade == "top" ? "Top quality" : "Lower quality").font(.caption2).foregroundStyle(.muted)
            } else {
                Text(copy.coversEpisode == true ? "Whole season" : "Turned down").font(.caption.weight(.semibold)).foregroundStyle(.dim)
            }
        }
        .accessibilityElement(children: .combine)
    }
}

func points(_ n: Double) -> String {
    let i = Int(n.rounded())
    return i > 0 ? "+\(i)" : i == 0 ? "0" : "−\(-i)"
}

/// The short facts about a copy, shared by the list and its details.
enum CopyFacts {
    static func size(_ bytes: Double?) -> String {
        bytes.map { ByteCountFormatter.string(fromByteCount: Int64($0), countStyle: .file) } ?? "Size unknown"
    }

    static func sharing(_ c: CopyView) -> String {
        guard let s = c.seeders else { return "Sharing unknown" }
        return s == 1 ? "1 sharing" : "\(s.formatted()) sharing"
    }

    static func line(_ c: CopyView) -> String {
        [size(c.sizeBytes), sharing(c), c.sources.first?.name].compactMap { $0 }.joined(separator: " · ")
    }

    static func badges(_ c: CopyView) -> [String] {
        guard let d = c.details else { return [c.qualityLabel] }
        let hdr = d.hdr.contains("DV") ? (d.hdr.count > 1 ? "Dolby Vision + HDR" : "Dolby Vision") : d.hdr.first { $0 != "SDR" }
        return [c.qualityLabel, hdr, d.atmos ? "Atmos" : d.audio, d.service, d.repack ? "Fixed re-release" : nil].compactMap { $0 } + d.editions
    }
}

struct Badges: View {
    let copy: CopyView
    var best = false

    var body: some View {
        FlowRow(spacing: 6) {
            if best {
                Text("Best pick").font(.caption2.weight(.bold)).foregroundStyle(.amberInk)
                    .padding(.horizontal, 8).padding(.vertical, 3).background(Color.amber, in: Capsule())
            }
            ForEach(CopyFacts.badges(copy), id: \.self) { b in
                Text(b).font(.caption2.weight(.semibold)).foregroundStyle(.textPrimary)
                    .padding(.horizontal, 8).padding(.vertical, 3).overlay(Capsule().stroke(Color.lineStrong, lineWidth: 1))
            }
        }
    }
}

/// Lays chips out in lines, wrapping when a line is full.
struct FlowRow: Layout {
    var spacing: CGFloat = 6

    func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
        let width = proposal.width ?? .infinity
        var (x, y, line, widest) = (CGFloat(0), CGFloat(0), CGFloat(0), CGFloat(0))
        for s in subviews {
            let size = s.sizeThatFits(.unspecified)
            if x > 0 && x + size.width > width { y += line + spacing; x = 0; line = 0 }
            x += size.width + spacing
            line = max(line, size.height)
            widest = max(widest, x - spacing)
        }
        return CGSize(width: min(widest, width), height: y + line)
    }

    func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
        var (x, y, line) = (bounds.minX, bounds.minY, CGFloat(0))
        for s in subviews {
            let size = s.sizeThatFits(.unspecified)
            if x > bounds.minX && x + size.width > bounds.maxX { y += line + spacing; x = bounds.minX; line = 0 }
            s.place(at: CGPoint(x: x, y: y), proposal: ProposedViewSize(size))
            x += size.width + spacing
            line = max(line, size.height)
        }
    }
}

/// One release up close: everything the site and its name say, why it ranks where it does,
/// a link to its page, and Download.
struct ReleaseDetailView: View {
    let copy: CopyView
    let model: FindCopiesModel
    let title: TitleModel
    @Environment(AppModel.self) private var app
    @Environment(\.openURL) private var openURL

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                Badges(copy: copy, best: copy.accepted && copy.id == model.result?.copies.first { $0.accepted }?.id)
                Text(copy.title).font(.callout.monospaced()).foregroundStyle(.textPrimary).textSelection(.enabled)
                if let v = copy.vsYours { StateLine(text: v.message, tone: v.better ? .ready : .neutral) }
                ForEach(copy.rejections, id: \.self) { StateLine(text: $0.message, tone: .needsYou) }

                PanelCard {
                    ForEach(Array(facts.enumerated()), id: \.offset) { i, f in
                        LabeledContent(f.0) { Text(f.1).foregroundStyle(.textPrimary).multilineTextAlignment(.trailing) }
                            .font(.subheadline).foregroundStyle(.muted)
                            .padding(.horizontal, 12).frame(minHeight: 44)
                        if i < facts.count - 1 { Divider().overlay(Color.line) }
                    }
                }

                if let link = copy.infoUrl, let url = URL(string: link) {
                    Button("Open on \(copy.sources.first?.name ?? "the site")", systemImage: "safari") { openURL(url) }
                        .buttonStyle(QuietButtonStyle())
                }

                SectionTitle(text: "Why it ranks here")
                PanelCard {
                    HStack {
                        Text("Points").foregroundStyle(.muted)
                        Spacer()
                        Text(points(copy.score)).font(.headline.monospacedDigit()).foregroundStyle(.amber)
                    }
                    .padding(12)
                    if copy.rules.isEmpty {
                        Divider().overlay(Color.line)
                        Text("No rules in \(model.result?.profile.name ?? "the profile") match this copy.").font(.footnote).foregroundStyle(.muted).padding(12).frame(maxWidth: .infinity, alignment: .leading)
                    }
                    ForEach(copy.rules, id: \.trashId) { r in
                        Divider().overlay(Color.line)
                        HStack(alignment: .firstTextBaseline, spacing: 10) {
                            Text(points(Double(r.points))).font(.footnote.weight(.semibold).monospacedDigit()).foregroundStyle(r.points > 0 ? Color.readyTeal : Color.warn).lineLimit(1).fixedSize().frame(minWidth: 52, alignment: .trailing)
                            VStack(alignment: .leading, spacing: 2) {
                                Text(r.label).font(.footnote.weight(.semibold)).foregroundStyle(.textPrimary)
                                if !r.explain.isEmpty { Text(r.explain).font(.caption).foregroundStyle(.muted).fixedSize(horizontal: false, vertical: true) }
                            }
                        }
                        .padding(12).frame(maxWidth: .infinity, alignment: .leading)
                        .accessibilityElement(children: .combine)
                    }
                }
            }
            .padding(16)
        }
        .background(.ink)
        .navigationTitle(copy.qualityLabel)
        .navigationBarTitleDisplayMode(.inline)
        .safeAreaInset(edge: .bottom) {
            Group {
                if let id = copy.id, let message = model.sent[id] {
                    StateLine(text: message, tone: .ready).frame(maxWidth: .infinity, minHeight: 50)
                } else {
                    Button {
                        Task { await model.download(copy, app: app, title: title, anyway: copy.coversEpisode == true) }
                    } label: {
                        if model.sending == copy.id { ProgressView().tint(.amberInk) } else { Text(copy.coversEpisode == true ? "Download the whole season" : "Download this copy") }
                    }
                    .buttonStyle(PrimaryButtonStyle())
                    .disabled(model.sending != nil || copy.id == nil)
                }
            }
            .padding(.horizontal, 16).padding(.vertical, 8)
            .background(.ink)
        }
    }

    private var facts: [(String, String)] {
        let d = copy.details
        var out: [(String, String)] = [
            ("Size", CopyFacts.size(copy.sizeBytes)),
            ("Sharing", copy.seeders.map { "\($0.formatted()) sharing · \(copy.leechers.map { $0.formatted() } ?? "?") downloading" } ?? "Unknown"),
            ("Posted", copy.publishedAt.map { Date(timeIntervalSince1970: $0 / 1000).formatted(date: .abbreviated, time: .omitted) } ?? "Unknown"),
            ("Found on", copy.sources.map(\.name).joined(separator: ", ")),
        ]
        if let d {
            let picture = [d.resolution.map { "\($0)p" }, d.codec, d.hdr.filter { $0 != "SDR" }.joined(separator: " + ")].compactMap { $0 }.filter { !$0.isEmpty }
            out.append(("Picture", picture.isEmpty ? "Unknown" : picture.joined(separator: " · ")))
            let sound = [d.audio, d.atmos ? "Atmos" : nil].compactMap { $0 }
            out.append(("Sound", sound.isEmpty ? "Unknown" : sound.joined(separator: " · ")))
            if let s = d.service { out.append(("From", s)) }
            if let g = d.group { out.append(("Released by", g)) }
            if !d.editions.isEmpty { out.append(("Edition", d.editions.joined(separator: ", "))) }
        }
        return out
    }
}
