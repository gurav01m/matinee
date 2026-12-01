import { useEffect, useState } from 'react';
import api, { errMsg } from '../../api.js';
import Poster from '../../components/Poster.jsx';
import { Alert, useTitle } from '../../components/ui.jsx';
import { runtime } from '../../format.js';

const MOTIFS = ['sun', 'rings', 'bars', 'grid', 'wave', 'moon', 'beam', 'dots'];
const BLANK = {
  title: '', tagline: '', description: '', genres: [], durationMin: 120, certificate: 'UA', language: 'Hindi', director: '', cast: '',
  releaseDate: '', posterUrl: '', palette: { bg: '#1c1a18', ink: '#efe9de', accent: '#f0b44c' }, motif: 'sun', active: true,
};

function FilmForm({ initial, genres, onDone, onCancel }) {
  const [f, setF] = useState(initial);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const toggleGenre = (g) => setF({ ...f, genres: f.genres.includes(g) ? f.genres.filter((x) => x !== g) : f.genres.length < 3 ? [...f.genres, g] : f.genres });

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    const body = { ...f, durationMin: Number(f.durationMin), cast: f.cast.split(',').map((c) => c.trim()).filter(Boolean) };
    delete body._id;
    try {
      if (initial._id) await api.put(`/admin/movies/${initial._id}`, body);
      else await api.post('/admin/movies', body);
      onDone();
    } catch (err) {
      setError(errMsg(err));
      setBusy(false);
    }
  };

  return (
    <form className="surface pad film-form" onSubmit={submit}>
      <div className="film-form-grid">
        <div className="vstack gap-3">
          <h2 className="section-title m-0">{initial._id ? `Edit ${initial.title}` : 'Add a film'}</h2>
          <div>
            <label className="form-label" htmlFor="ft">Title</label>
            <input id="ft" className="form-control" required maxLength={80} value={f.title} onChange={set('title')} />
          </div>
          <div>
            <label className="form-label" htmlFor="ftag">Tagline</label>
            <input id="ftag" className="form-control" maxLength={120} value={f.tagline} onChange={set('tagline')} />
          </div>
          <div>
            <label className="form-label" htmlFor="fd">Description</label>
            <textarea id="fd" className="form-control" rows={4} required minLength={10} maxLength={1200} value={f.description} onChange={set('description')} />
          </div>
          <div>
            <span className="form-label d-block">Genres <span className="muted">up to 3</span></span>
            <div className="genre-row tight">
              {genres.map((g) => (
                <button type="button" key={g} className={`chip ${f.genres.includes(g) ? 'on' : ''}`} onClick={() => toggleGenre(g)} aria-pressed={f.genres.includes(g)}>{g}</button>
              ))}
            </div>
          </div>
          <div className="row g-3">
            <div className="col-6 col-md-3">
              <label className="form-label" htmlFor="fdur">Minutes</label>
              <input id="fdur" type="number" min={40} max={240} className="form-control" required value={f.durationMin} onChange={set('durationMin')} />
            </div>
            <div className="col-6 col-md-3">
              <label className="form-label" htmlFor="fc">Certificate</label>
              <select id="fc" className="form-select" value={f.certificate} onChange={set('certificate')}>
                {['U', 'UA', 'A'].map((c) => <option key={c}>{c}</option>)}
              </select>
            </div>
            <div className="col-6 col-md-3">
              <label className="form-label" htmlFor="fl">Language</label>
              <input id="fl" className="form-control" maxLength={30} value={f.language} onChange={set('language')} />
            </div>
            <div className="col-6 col-md-3">
              <label className="form-label" htmlFor="fr">Release</label>
              <input id="fr" type="date" className="form-control" value={f.releaseDate} onChange={set('releaseDate')} />
            </div>
          </div>
          <div className="row g-3">
            <div className="col-md-6">
              <label className="form-label" htmlFor="fdir">Director</label>
              <input id="fdir" className="form-control" maxLength={60} value={f.director} onChange={set('director')} />
            </div>
            <div className="col-md-6">
              <label className="form-label" htmlFor="fcast">Cast <span className="muted">comma separated</span></label>
              <input id="fcast" className="form-control" maxLength={600} value={f.cast} onChange={set('cast')} />
            </div>
          </div>
          <div>
            <label className="form-label" htmlFor="fp">Poster image link <span className="muted">optional, https</span></label>
            <input id="fp" className="form-control" maxLength={400} placeholder="Leave empty to use the typeset poster" value={f.posterUrl} onChange={set('posterUrl')} />
          </div>
          <label className="form-check d-flex gap-2 align-items-center">
            <input type="checkbox" className="form-check-input m-0" checked={f.active} onChange={(e) => setF({ ...f, active: e.target.checked })} />
            <span>Showing on the site</span>
          </label>
          <Alert>{error}</Alert>
          <div className="d-flex gap-2">
            <button className="btn btn-accent" disabled={busy}>{busy ? 'Saving…' : initial._id ? 'Save film' : 'Add film'}</button>
            <button type="button" className="btn btn-quiet" onClick={onCancel}>Cancel</button>
          </div>
        </div>
        <div className="poster-editor">
          <Poster movie={{ ...f, title: f.title || 'Untitled' }} size="lg" />
          <div className="row g-2 mt-2">
            {['bg', 'ink', 'accent'].map((k) => (
              <div className="col-4" key={k}>
                <label className="form-label" htmlFor={`pc-${k}`}>{{ bg: 'Ground', ink: 'Type', accent: 'Accent' }[k]}</label>
                <input id={`pc-${k}`} type="color" className="form-control form-control-color w-100" value={f.palette[k]} onChange={(e) => setF({ ...f, palette: { ...f.palette, [k]: e.target.value } })} />
              </div>
            ))}
          </div>
          <label className="form-label mt-2" htmlFor="fm">Motif</label>
          <select id="fm" className="form-select" value={f.motif} onChange={set('motif')}>
            {MOTIFS.map((m) => <option key={m}>{m}</option>)}
          </select>
        </div>
      </div>
    </form>
  );
}

export default function AdminFilms() {
  useTitle('Films');
  const [list, setList] = useState(null);
  const [genres, setGenres] = useState([]);
  const [editing, setEditing] = useState(null);
  const [confirm, setConfirm] = useState(null);
  const [msg, setMsg] = useState(['', '']);
  const load = () => api.get('/admin/movies').then((r) => setList(r.data));
  useEffect(() => {
    load();
    api.get('/genres').then((r) => setGenres(r.data));
  }, []);

  const edit = (m) => {
    setMsg(['', '']);
    setEditing(
      m
        ? { ...BLANK, ...m, cast: (m.cast || []).join(', '), releaseDate: m.releaseDate ? m.releaseDate.slice(0, 10) : '', tagline: m.tagline || '', director: m.director || '', posterUrl: m.posterUrl || '' }
        : BLANK
    );
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  const remove = async (m) => {
    try {
      const { data } = await api.delete(`/admin/movies/${m._id}`);
      setMsg(['ok', data.archived ? `${m.title} has past bookings, so it was archived and its future shows cancelled` : `${m.title} was deleted`]);
      load();
    } catch (e) {
      setMsg(['bad', errMsg(e)]);
    }
    setConfirm(null);
  };

  return (
    <div className="vstack gap-4">
      <div className="dash-head row-head">
        <div>
          <h1 className="page-title">Films</h1>
          <p className="text-2 m-0">{list ? `${list.filter((m) => m.active).length} showing, ${list.filter((m) => !m.active).length} archived` : ' '}</p>
        </div>
        {!editing && <button className="btn btn-accent" onClick={() => edit(null)}>Add a film</button>}
      </div>
      {editing && (
        <FilmForm
          key={editing._id || 'new'}
          initial={editing}
          genres={genres}
          onCancel={() => setEditing(null)}
          onDone={() => {
            setMsg(['ok', editing._id ? 'Film saved' : 'Film added']);
            setEditing(null);
            load();
          }}
        />
      )}
      <Alert kind={msg[0]}>{msg[1]}</Alert>
      <div className="surface">
        <table className="table-quiet films-table">
          <thead>
            <tr>
              <th>Film</th>
              <th className="d-none d-md-table-cell">Genres</th>
              <th className="d-none d-sm-table-cell">Runtime</th>
              <th className="text-end">Upcoming</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {(list || []).map((m) => (
              <tr key={m._id} className={m.active ? '' : 'dim'}>
                <td>
                  <div className="d-flex gap-3 align-items-center">
                    <Poster movie={m} size="xs" />
                    <div>
                      {m.title}
                      <div className="small-meta">{m.active ? `${m.certificate} · ${m.language}` : 'Archived'}</div>
                    </div>
                  </div>
                </td>
                <td className="d-none d-md-table-cell text-2">{m.genres.join(', ')}</td>
                <td className="d-none d-sm-table-cell mono">{runtime(m.durationMin)}</td>
                <td className="text-end mono">{m.upcoming}</td>
                <td className="text-end">
                  {confirm === m._id ? (
                    <span className="d-inline-flex gap-2">
                      <button className="btn btn-danger-quiet btn-sm" onClick={() => remove(m)}>Delete</button>
                      <button className="btn btn-quiet btn-sm" onClick={() => setConfirm(null)}>Keep</button>
                    </span>
                  ) : (
                    <span className="d-inline-flex gap-2">
                      <button className="btn btn-quiet btn-sm" onClick={() => edit(m)}>Edit</button>
                      <button className="btn btn-quiet btn-sm" onClick={() => setConfirm(m._id)}>Delete</button>
                    </span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
