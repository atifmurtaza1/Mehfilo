import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { api } from '../api.js';
import { ArtistCard, CATEGORY_META, EmptyState, Spinner } from '../components.jsx';

export default function Discover() {
  const [params, setParams] = useSearchParams();
  const category = params.get('category') || '';
  const [query, setQuery] = useState(params.get('q') || '');
  const [city, setCity] = useState('');
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    setData(null);
    setError('');
    const qs = new URLSearchParams();
    if (category) qs.set('category', category);
    if (query.trim()) qs.set('q', query.trim());
    api(`/artists${qs.toString() ? `?${qs}` : ''}`)
      .then((d) => { if (active) setData(d); })
      .catch((e) => { if (active) setError(e.message); });
    return () => { active = false; };
  }, [category, query]);

  const categories = ['', ...Object.keys(CATEGORY_META)];

  function pickCategory(next) {
    const nextParams = new URLSearchParams(params);
    if (next) nextParams.set('category', next);
    else nextParams.delete('category');
    nextParams.delete('q');
    setParams(nextParams, { replace: true });
  }

  const artists = useMemo(() => {
    if (!data) return [];
    return city ? data.artists.filter((a) => a.city === city) : data.artists;
  }, [data, city]);

  const cities = data?.cities || [];

  return (
    <div className="page">
      <div className="page-head">
        <div className="container">
          <p className="eyebrow"><span className="eyebrow-bar" />Discover</p>
          <h1>Find your artist</h1>
          <p className="lead">Search by name, category or city. Open a profile to see performances and send a booking request.</p>
        </div>
      </div>

      <div className="container">
        <div className="filters">
          <div className="search-box">
            <span aria-hidden="true">🔍</span>
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search artists, cities, performances…"
              aria-label="Search artists"
            />
          </div>
          <select value={city} onChange={(e) => setCity(e.target.value)} aria-label="Filter by city">
            <option value="">All cities</option>
            {cities.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </div>

        <div className="chip-row" role="group" aria-label="Filter by category">
          {categories.map((c) => (
            <button
              key={c || 'all'}
              type="button"
              className={`chip-btn ${category === c ? 'active' : ''}`}
              onClick={() => pickCategory(c)}
            >
              {c ? `${CATEGORY_META[c].icon} ${c}` : '✨ All artists'}
            </button>
          ))}
        </div>

        {error && <div className="alert alert-error">{error}</div>}
        {!data && !error && <Spinner label="Loading artists…" />}

        {data && (
          <>
            <p className="result-count">
              {artists.length} {artists.length === 1 ? 'artist' : 'artists'} found
              {category ? ` in ${category}` : ''}{city ? ` · ${city}` : ''}
            </p>
            {artists.length === 0 ? (
              <EmptyState icon="🔎" title="No artists match your search">
                Try another category, city or search word.
              </EmptyState>
            ) : (
              <div className="artist-grid">
                {artists.map((a) => <ArtistCard key={a.id} artist={a} />)}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
