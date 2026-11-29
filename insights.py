"""Interactive ARISE Operations dashboard (Plotly Dash). Reads existing records; never mutates a case.

State (measure, student, stage, term, search, list tab) is mirrored to the parent portal so a record can be
opened and the exact filtered list is still there on return."""
from datetime import date, timedelta
from dash import Dash, Input, Output, State, ctx, dcc, html
from flask import has_request_context, request
from starlette.middleware.wsgi import WSGIMiddleware
import plotly.graph_objects as go

METRICS = {'eligible': 'Eligible students', 'prep': 'Preparation progress', 'review': 'Pending verifications',
           'placement': 'Placements', 'missing': 'Missing forms', 'due': 'Upcoming deadlines'}
KEYS = list(METRICS)
NOTES = ['Academic threshold met', 'Approved of required', 'Awaiting a reviewer', 'Confirmed records',
         'Not yet submitted', 'Next 30 days']
STAGES = ['Eligibility', 'Preparation', 'Placement', 'Internship', 'Completion']
GROUPS = [('needs', 'Needs action'), ('waiting', 'Waiting on others'), ('done', 'Completed')]
ARISE_ROLES = ('ARISE Manager', 'ARISE Staff')
PAGE = 50
BLUE, BLUE_L, GREY, MAROON = '#2A2E35', '#B08D57', '#E4E0D8', '#A2262C'  # charcoal, gold, stone, AURAK crimson
FONT = 'Hanken Grotesk, Segoe UI, system-ui, sans-serif'
TRANSPARENT = 'rgba(0,0,0,0)'


def bucket(t):
    if t['code'] == 'FORM1':
        return 0
    return {1: 1, 2: 2, 3: 3}.get(int(t['stage'][:2]), 4)


def journey(h):
    """Same stage rules as the portal: a stage is complete when all its records are approved."""
    groups = [[t for t in h['tasks'] if bucket(t) == i] for i in range(5)]
    cleared = bool(h['placements']) and all(p['final_clearance'] == 'Cleared' for p in h['placements'])
    complete = [bool(g) and all(t['state'] == 'Approved' for t in g) and (i != 2 or cleared) for i, g in enumerate(groups)]
    cur = next((i for i, c in enumerate(complete) if not c), 4)
    return groups, complete, cur


def project(homes, asof, term='', search=''):
    res = {k: [] for k in METRICS}
    res['stage'] = []
    progress, stage_counts, approved = [], [0] * 5, 0
    asof_s = asof.isoformat(); soon = (asof + timedelta(days=14)).isoformat(); month = (asof + timedelta(days=30)).isoformat()
    for h in homes:
        k = h['case']; sid, cid = k['sid'], k['id']
        if term and k['term'] != term:
            continue
        if search and search.lower().strip() not in ' '.join([sid, k['program'], k['course'], k['term']]).lower():
            continue
        groups, complete, cur = journey(h)
        not_elig = h['eligibility'].get('status') == 'Not eligible'
        stage_counts[cur] += 1

        def flags(t):
            out = []
            if t['state'] != 'Approved':
                if t['due'] and t['due'] < asof_s:
                    out.append(('bad', 'Overdue by %d d' % (asof - date.fromisoformat(t['due'])).days))
                elif t['due'] and t['due'] <= soon:
                    out.append(('warn', 'Due soon'))
                if t['blocked']:
                    out.append(('lock', 'Blocked'))
            return out

        def task_row(t):
            g = 'done' if t['state'] == 'Approved' else 'needs' if (t['responsible'] in ARISE_ROLES and not t['blocked']) else 'waiting'
            return dict(sid=sid, cid=cid, course=k['course'], title=t['title'], state=t['state'], who=t['responsible'], due=t['due'], group=g,
                        flags=flags(t), href='#/record/%d/%d/%s?from=operations' % (cid, t['pid'], t['code']))

        def student_row(title, state, who, g, flg=()):
            return dict(sid=sid, cid=cid, course=k['course'], title=title, state=state, who=who, due='', group=g, flags=list(flg), href='#/students/%d' % cid)

        prep = [t for t in h['tasks'] if bucket(t) <= 1]
        pdone = sum(t['state'] == 'Approved' for t in prep)
        pending_arise = any(t['state'] == 'Pending Verification' and t['responsible'] == 'ARISE Manager' for t in prep)
        who_next = next((t['responsible'] for t in prep if t['state'] != 'Approved' and not t['blocked']), '') or '–'
        sgroup = 'done' if prep and pdone == len(prep) else 'needs' if pending_arise else 'waiting'
        if h['eligibility'].get('status') == 'Academically eligible':
            res['eligible'].append(student_row('%s · %d of %d preparation records approved' % (k['program'], pdone, len(prep)), 'Academically eligible', who_next, sgroup))
        r = student_row('Now in %s' % STAGES[cur], 'Not eligible' if not_elig else 'In progress', who_next, sgroup, [('lock', 'Not eligible')] if not_elig else [])
        r['stage'] = cur
        res['stage'].append(r)
        for p in h['placements']:
            ready = complete[0] and complete[1] and bool(groups[2]) and all(t['state'] == 'Approved' for t in groups[2])
            g = 'done' if p['final_clearance'] == 'Cleared' else 'needs' if ready else 'waiting'
            res['placement'].append(student_row(p['legal_name'] + ' · ' + p['role_title'], p['final_clearance'], 'ARISE Manager' if g == 'needs' else 'Student and signers', g))
        total = done = 0
        for t in h['tasks']:
            row = task_row(t)
            if not t['pid']:
                total += 1; done += t['state'] == 'Approved'; res['prep'].append(row)
            if t['state'] == 'Approved':
                continue
            if t['state'] == 'Pending Verification':
                res['review'].append(row)
            if not t['blocked'] and t['state'] in ('Not Started', 'Draft', 'Returned for Correction'):
                res['missing'].append(row)
            if t['due'] and asof_s <= t['due'] <= month:
                res['due'].append(row)
        pend = sum(1 for t in h['tasks'] if not t['pid'] and t['state'] == 'Pending Verification')
        progress.append((sid, done, pend, total))
        approved += done
    res['due'].sort(key=lambda r: r['due'])
    return res, progress, stage_counts, approved


def _is_arise():
    if not has_request_context():
        return True  # Dash builds a validation layout at start-up
    return request.cookies.get('perspective', 'Student').strip('"') in ARISE_ROLES


def _badge(state):
    cls = {'Approved': 'ok', 'Pending Verification': 'review', 'Returned for Correction': 'bad'}.get(state, '')
    label = {'Pending Verification': 'In review', 'Returned for Correction': 'Returned', 'Not Started': 'Not started', 'Draft': 'Draft saved'}.get(state, state)
    return html.Span(label, className='badge ' + cls)


def _blank():
    return (*([''] * 12), go.Figure(), go.Figure(), '', '', *(['', '', '']), *(['tab'] * 3), *(['false'] * 3), {'display': 'none'})


def mount_insights(app, today):
    board = Dash(__name__, requests_pathname_prefix='/insights/', routes_pathname_prefix='/',
                 external_stylesheets=['/static/tokens.css', '/static/insights.css'],
                 title='ARISE Operations | AURAK', update_title=None)
    board.index_string = board.index_string.replace('</body>', """<script>
new ResizeObserver(function(){parent.postMessage({type:'insights-height',height:document.documentElement.scrollHeight},location.origin)}).observe(document.body);
document.addEventListener('click',function(e){var a=e.target.closest('[data-route]');if(!a)return;
 if(window.parent!==window&&!e.ctrlKey&&!e.metaKey&&!e.shiftKey){e.preventDefault();parent.postMessage({type:'open-route',hash:a.getAttribute('data-route')},location.origin);}});
</script></body>""")

    def layout():
        if not _is_arise():
            return html.Main(html.Div([html.Strong('ARISE staff only'), html.P('Switch the prototype role to ARISE Staff or ARISE Manager to see operations.')], className='empty'))
        terms = sorted({h['case']['term'] for h in app.state.dashboard_cases()})
        a = request.args if has_request_context() else {}
        m = a.get('m', 'review'); m = m if (m in METRICS or m == 'stage') else 'review'
        sel = dict(m=m, sid=a.get('sid', ''), stage=a.get('stage', ''), tab=a.get('tab', ''))
        return html.Main([
            html.Div([
                html.Label(['Search', dcc.Input(id='search', type='search', value=a.get('q', ''), placeholder='Student ID, programme or course', debounce=True)], className='grow'),
                html.Div([html.Span('Term', className='lab'), dcc.RadioItems(id='term', options=[{'label': 'All terms', 'value': ''}] + [{'label': v, 'value': v} for v in terms], value=a.get('term', ''), inline=True, className='seg')], role='group', **{'aria-label': 'Term'}),
                html.Button('Refresh', id='refresh', n_clicks=0, className='btn')], className='filters'),
            html.Div([html.Button([html.Span(v, className='k'), html.Strong(id='count-' + k, className='v'), html.Small(NOTES[i], className='n'), html.Span(id='chip-' + k, className='chip')],
                                  id='metric-' + k, n_clicks=0, className='kpi', **{'aria-pressed': 'false'}) for i, (k, v) in enumerate(METRICS.items())],
                     className='kpis', role='group', **{'aria-label': 'Key measures'}),
            html.Div([
                html.Section([html.H2('Preparation by student'), html.P('Select a bar to see that student’s records.', className='hint'),
                              dcc.Graph(id='chart', config={'displayModeBar': False, 'responsive': True}, style={'height': '215px'})], className='card'),
                html.Section([html.H2('Where students are in the journey'), html.P('Select a stage to list the students in it.', className='hint'),
                              dcc.Graph(id='chart-stage', config={'displayModeBar': False, 'responsive': True}, style={'height': '215px'})], className='card')], className='charts'),
            dcc.Store(id='selection', data=sel),
            html.Section([html.Div([html.H2(id='list-title', **{'aria-live': 'polite'}), html.Button('Clear filter', id='clear', n_clicks=0, className='btn sm')], className='listhead'),
                          html.Div([html.Button(id='tab-' + k, n_clicks=0, className='tab', **{'aria-pressed': 'false'}) for k, _ in GROUPS], className='tabs', role='group', **{'aria-label': 'Work status'}),
                          html.Div(id='records')], id='results', className='card'),
            html.Footer('Missing forms are unblocked records not yet submitted, including drafts and returned items. Blocked records are excluded until their stage opens. Demo data; notifications are simulated.')
        ])
    board.layout = layout

    @board.callback(Output('selection', 'data'), [Input('metric-' + k, 'n_clicks') for k in KEYS], Input('chart', 'clickData'), Input('chart-stage', 'clickData'),
                    *[Input('tab-' + k, 'n_clicks') for k, _ in GROUPS], Input('clear', 'n_clicks'), State('selection', 'data'), prevent_initial_call=True)
    def select(*args):
        sel = dict(args[-1]); t = ctx.triggered_id; n = len(KEYS)
        if t == 'chart' and args[n]:
            sel.update(m='prep', sid=args[n]['points'][0]['customdata'], stage='', tab='')
        elif t == 'chart-stage' and args[n + 1]:
            sel.update(m='stage', stage=str(args[n + 1]['points'][0]['customdata']), sid='', tab='')
        elif t and t.startswith('metric-'):
            sel.update(m=t[7:], sid='', stage='', tab='')
        elif t and t.startswith('tab-'):
            sel.update(tab=t[4:])
        elif t == 'clear':
            sel.update(m='review', sid='', stage='', tab='')
        return sel

    @board.callback(*[Output('count-' + k, 'children') for k in KEYS], *[Output('chip-' + k, 'children') for k in KEYS],
                    Output('chart', 'figure'), Output('chart-stage', 'figure'), Output('list-title', 'children'), Output('records', 'children'),
                    *[Output('tab-' + k, 'children') for k, _ in GROUPS], *[Output('tab-' + k, 'className') for k, _ in GROUPS], *[Output('tab-' + k, 'aria-pressed') for k, _ in GROUPS],
                    Output('clear', 'style'), Input('selection', 'data'), Input('term', 'value'), Input('search', 'value'), Input('refresh', 'n_clicks'))
    def render(sel, term, search, _):
        if not _is_arise():
            return _blank()
        asof = today()
        groups, progress, stage_counts, approved = project(app.state.dashboard_cases(), asof, term or '', search or '')
        key = sel['m'] if sel['m'] in groups else 'review'
        sid, stage = sel.get('sid', ''), sel.get('stage', '')
        rows = [r for r in groups[key] if (not sid or r['sid'] == sid) and (stage == '' or r.get('stage') == int(stage))]
        counts = {g: [r for r in rows if r['group'] == g] for g, _ in GROUPS}
        tab = sel.get('tab') or next((g for g, _ in GROUPS if counts[g]), 'needs')
        shown = counts[tab]

        def entry(r):
            fl = [html.Span(t, className='badge ' + c) for c, t in r['flags']]
            return html.Tr([html.Td(html.B(r['sid'])), html.Td([r['title'], html.Br(), html.Small(r['course'], className='muted')]), html.Td(_badge(r['state'])),
                            html.Td(r['who'] if r['group'] != 'done' else html.Span('–', className='muted')),
                            html.Td([r['due'] or html.Span('Not set', className='muted'), *([html.Br()] + fl if fl else [])]),
                            html.Td(html.A('Open', href='/' + r['href'], target='_top', className='btn sm', **{'data-route': r['href'], 'aria-label': 'Open %s for %s' % (r['title'], r['sid'])}), className='act')])
        if shown:
            table = html.Div(html.Table([html.Thead(html.Tr([html.Th(i, scope='col') for i in ('Student', 'Record', 'Status', 'With', 'Deadline', '')])),
                                         html.Tbody([entry(r) for r in shown[:PAGE]])], className='t'), className='tablewrap')
            if len(shown) > PAGE:
                table = html.Div([table, html.P('Showing %d of %d. Search or pick a student to narrow the list.' % (PAGE, len(shown)), className='hint')])
        else:
            table = html.Div([html.Strong('Nothing here'), 'No records in this group for the current filters.'], className='empty')
        label = METRICS.get(key) or ('Students in ' + (STAGES[int(stage)] if stage != '' else 'every stage'))
        title = '%s%s · %d' % (label, ' · ' + sid if sid else '', len(rows))
        cnt = ['%d/%d' % (approved, len(groups[k])) if k == 'prep' else len(groups[k]) for k in KEYS]
        chips = [''] * 6
        od = sum(1 for r in groups['prep'] if any(c == 'bad' for c, _ in r['flags']))
        chips[KEYS.index('due')] = '%d overdue' % od if od else ''
        need = sum(1 for r in groups['review'] if r['group'] == 'needs')
        chips[KEYS.index('review')] = '%d for ARISE' % need if need else ''
        ordered = sorted(progress, key=lambda x: (x[3] - x[1], x[0]), reverse=True)[:8][::-1]  # least complete first, top 8
        h1 = 215
        fig = go.Figure()
        for name, color, fn in (('Approved', BLUE, lambda p: p[1]), ('In review', BLUE_L, lambda p: p[2]), ('Not yet submitted', GREY, lambda p: p[3] - p[1] - p[2])):
            fig.add_trace(go.Bar(name=name, y=[p[0] for p in ordered], x=[fn(p) for p in ordered], orientation='h', marker_color=color,
                                 customdata=[p[0] for p in ordered], hovertemplate='%{y}: %{x} ' + name.lower() + '<extra></extra>'))
        fig.update_layout(barmode='stack', height=h1, margin=dict(t=8, r=8, b=40, l=8), paper_bgcolor=TRANSPARENT, plot_bgcolor=TRANSPARENT, font=dict(color='#15171B', size=12, family=FONT),
                          legend=dict(orientation='h', y=-0.2, x=0), xaxis=dict(gridcolor='#ECE8E1', fixedrange=True), yaxis=dict(type='category', fixedrange=True, automargin=True), bargap=.35)
        fs = go.Figure(go.Bar(x=STAGES, y=stage_counts, customdata=list(range(5)), text=stage_counts, textposition='outside', cliponaxis=False,
                              marker_color=[MAROON if (key == 'stage' and stage == str(i)) else BLUE for i in range(5)], hovertemplate='%{x}: %{y} students<extra></extra>'))
        fs.update_layout(height=h1, margin=dict(t=22, r=8, b=40, l=28), paper_bgcolor=TRANSPARENT, plot_bgcolor=TRANSPARENT, font=dict(color='#15171B', size=12, family=FONT),
                         yaxis=dict(gridcolor='#ECE8E1', fixedrange=True, dtick=1, rangemode='tozero'), xaxis=dict(fixedrange=True), bargap=.4, showlegend=False)
        tabs = ['%s (%d)' % (lab, len(counts[g])) for g, lab in GROUPS]
        classes = ['tab' + (' on' if g == tab else '') for g, _ in GROUPS]
        pressed = ['true' if g == tab else 'false' for g, _ in GROUPS]
        filtered = key != 'review' or bool(sid) or stage != ''
        return (*cnt, *chips, fig, fs, title, table, *tabs, *classes, *pressed, {'display': 'inline-flex'} if filtered else {'display': 'none'})

    board.clientside_callback(
        """function(s,term,q){
        ['eligible','prep','review','placement','missing','due'].forEach(function(k){var b=document.getElementById('metric-'+k);if(b)b.setAttribute('aria-pressed',String(k===s.m));});
        var p=new URLSearchParams();
        if(s.m&&s.m!=='review')p.set('m',s.m);if(s.sid)p.set('sid',s.sid);if(s.stage!==''&&s.stage!=null)p.set('stage',s.stage);
        if(s.tab)p.set('tab',s.tab);if(term)p.set('term',term);if(q)p.set('q',q);
        if(window.parent!==window)parent.postMessage({type:'ops-state',query:p.toString()},location.origin);
        return window.dash_clientside.no_update;}""",
        Output('results', 'title'), Input('selection', 'data'), Input('term', 'value'), Input('search', 'value'))
    app.mount('/insights', WSGIMiddleware(board.server))
