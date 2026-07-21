import { useState, useEffect, useCallback, useRef } from "react";

const API = "https://fakestoreapi.com";

/* ---------- tiny hash router ---------- */
function useHashRoute(){
  const parse = () => {
    const h = window.location.hash.replace(/^#\/?/, "");
    if (h.startsWith("product/")) return { name: "detail", id: h.split("/")[1] };
    return { name: "list" };
  };
  const [route, setRoute] = useState(parse());
  useEffect(() => {
    const onChange = () => setRoute(parse());
    window.addEventListener("hashchange", onChange);
    return () => window.removeEventListener("hashchange", onChange);
  }, []);
  return route;
}
const goTo = (path) => { window.location.hash = path; };

/* ---------- icons ---------- */
const SearchIcon = () => (
  <svg className="search-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
    <circle cx="11" cy="11" r="7"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>
  </svg>
);
const ArrowLeft = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3">
    <line x1="19" y1="12" x2="5" y2="12"/><polyline points="12 19 5 12 12 5"/>
  </svg>
);

function pad(id){ return "No. " + String(id).padStart(4, "0"); }
function capitalize(s){ return s ? s.charAt(0).toUpperCase() + s.slice(1) : s; }
function Stars({ rating }){
  const r = Math.round(rating || 0);
  return <span className="rating">{"★".repeat(r)}{"☆".repeat(Math.max(0,5-r))} {rating?.toFixed ? rating.toFixed(1) : rating}</span>;
}

/* ---------- Header ---------- */
function Header({ query, setQuery, categories, activeCat, setActiveCat, showControls }){
  return (
    <div className="header">
      <div className="header-top">
        <div className="brand" onClick={() => { goTo("/"); }}>
          <span className="brand-mark">EST. CATALOG</span>
          <div>
            <h1>Field Catalog</h1>
            <div className="brand-sub">an index of curious goods, cataloged &amp; cross-referenced</div>
          </div>
        </div>
        <div className="stamp">SPECIMEN<br/>VERIFIED</div>
      </div>

      {showControls && (
        <>
          <div className="controls">
            <div className="search-wrap">
              <SearchIcon/>
              <input
                type="text"
                placeholder="Search the catalog… e.g. 'shirt', 'ring'"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </div>
          </div>
          <div className="chip-row" style={{marginTop:12}}>
            <span
              className={"chip" + (activeCat === "" ? " active" : "")}
              onClick={() => setActiveCat("")}
            >all specimens</span>
            {categories.map((c) => (
              <span
                key={c.slug}
                className={"chip" + (activeCat === c.slug ? " active" : "")}
                onClick={() => setActiveCat(c.slug)}
              >{c.name}</span>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

/* ---------- Skeleton grid ---------- */
function SkeletonGrid({ count=8 }){
  return (
    <div className="grid">
      {Array.from({length: count}).map((_,i) => (
        <div className="skel-card" key={i}>
          <div className="skel-img"/>
          <div className="skel-line"/>
          <div className="skel-line short"/>
        </div>
      ))}
    </div>
  );
}

/* ---------- Error / Empty states ---------- */
function ErrorState({ message, onRetry }){
  return (
    <div className="state-box error">
      <div style={{fontSize:30}}>⚠</div>
      <div className="state-title">The ledger won't open</div>
      <div className="state-sub">{message || "Something went wrong while fetching the catalog."}</div>
      <button className="retry-btn" onClick={onRetry}>Try again</button>
    </div>
  );
}
function EmptyState({ onReset }){
  return (
    <div className="state-box">
      <div style={{fontSize:30}}>🗂</div>
      <div className="state-title">No specimens match</div>
      <div className="state-sub">Nothing in the catalog fits that search or filter. Try broadening your terms.</div>
      <button className="retry-btn" onClick={onReset}>Clear filters</button>
    </div>
  );
}

/* ---------- Product Card ---------- */
function ProductCard({ p }){
  return (
    <div
      className="card"
      tabIndex={0}
      onClick={() => goTo("/product/" + p.id)}
      onKeyDown={(e) => { if (e.key === "Enter") goTo("/product/" + p.id); }}
    >
      <span className="tag">{pad(p.id)}</span>
      <div className="card-img"><img src={p.image} alt={p.title} loading="lazy"/></div>
      <div className="card-body">
        <span className="card-cat">{p.category}</span>
        <h3 className="card-title">{p.title}</h3>
        <div className="card-foot">
          <span className="price">${p.price}</span>
          <Stars rating={p.rating?.rate}/>
        </div>
      </div>
    </div>
  );
}

/* ---------- List Page ---------- */
function ListPage(){
  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [activeCat, setActiveCat] = useState("");
  const [categories, setCategories] = useState([]);
  const [products, setProducts] = useState([]);
  const [status, setStatus] = useState("loading"); // loading | ok | error
  const [errMsg, setErrMsg] = useState("");
  const reqId = useRef(0);

  // debounce search
  useEffect(() => {
    const t = setTimeout(() => setDebouncedQuery(query.trim()), 350);
    return () => clearTimeout(t);
  }, [query]);

  // load categories once
  useEffect(() => {
    fetch(API + "/products/categories")
      .then(r => r.json())
      .then(data => {
        const norm = (data || []).map(c => ({ slug: c, name: capitalize(c) }));
        setCategories(norm);
      })
      .catch(() => {});
  }, []);

  const load = useCallback(() => {
    const myId = ++reqId.current;
    setStatus("loading");
    setErrMsg("");

    // fakestoreapi has no search endpoint or combined filters,
    // so fetch by category (or everything) and filter by title client-side.
    const url = activeCat
      ? API + "/products/category/" + encodeURIComponent(activeCat)
      : API + "/products";

    fetch(url)
      .then(r => {
        if (!r.ok) throw new Error("Server responded " + r.status);
        return r.json();
      })
      .then(data => {
        if (myId !== reqId.current) return;
        let list = Array.isArray(data) ? data : [];
        if (debouncedQuery) {
          const q = debouncedQuery.toLowerCase();
          list = list.filter(p => p.title.toLowerCase().includes(q));
        }
        setProducts(list);
        setStatus("ok");
      })
      .catch(err => {
        if (myId !== reqId.current) return;
        setErrMsg(err.message);
        setStatus("error");
      });
  }, [debouncedQuery, activeCat]);

  useEffect(() => { load(); }, [load]);

  return (
    <div>
      <Header
        query={query} setQuery={setQuery}
        categories={categories} activeCat={activeCat} setActiveCat={setActiveCat}
        showControls={true}
      />

      {status !== "loading" && status !== "error" && (
        <div className="result-line">
          <span>{products.length} specimen{products.length !== 1 ? "s" : ""} on record</span>
          {(debouncedQuery || activeCat) && (
            <span style={{cursor:"pointer", textDecoration:"underline"}}
              onClick={() => { setQuery(""); setActiveCat(""); }}>
              reset filters
            </span>
          )}
        </div>
      )}

      {status === "loading" && <SkeletonGrid/>}
      {status === "error" && <ErrorState message={errMsg} onRetry={load}/>}
      {status === "ok" && products.length === 0 && (
        <EmptyState onReset={() => { setQuery(""); setActiveCat(""); }}/>
      )}
      {status === "ok" && products.length > 0 && (
        <div className="grid">
          {products.map(p => <ProductCard key={p.id} p={p}/>)}
        </div>
      )}

      <div className="footer">Field Catalog — every specimen cross-referenced, nothing embellished.</div>
    </div>
  );
}

/* ---------- Detail Page ---------- */
function DetailPage({ id }){
  const [status, setStatus] = useState("loading");
  const [product, setProduct] = useState(null);
  const [errMsg, setErrMsg] = useState("");

  const load = useCallback(() => {
    setStatus("loading");
    fetch(API + "/products/" + id)
      .then(r => {
        if (!r.ok) throw new Error("Specimen not found (status " + r.status + ")");
        return r.json();
      })
      .then(data => { setProduct(data); setStatus("ok"); })
      .catch(err => { setErrMsg(err.message); setStatus("error"); });
  }, [id]);

  useEffect(() => { load(); }, [load]);

  return (
    <div>
      <Header showControls={false}/>
      <button className="back-link" onClick={() => goTo("/")}><ArrowLeft/> back to catalog</button>

      {status === "loading" && (
        <div className="detail-card">
          <div className="detail-grid">
            <div className="skel-img" style={{minHeight:320}}/>
            <div style={{padding:"28px 30px"}}>
              <div className="skel-line short"/>
              <div className="skel-line" style={{marginTop:20}}/>
              <div className="skel-line" style={{width:"70%"}}/>
              <div className="skel-line" style={{width:"90%"}}/>
            </div>
          </div>
        </div>
      )}

      {status === "error" && <ErrorState message={errMsg} onRetry={load}/>}

      {status === "ok" && product && (
        <div className="detail-card">
          <div className="detail-head">
            <span className="specimen-no">{pad(product.id)}</span>
            <span>category: {product.category}</span>
          </div>
          <div className="detail-grid">
            <div className="detail-img">
              <img src={product.image} alt={product.title}/>
            </div>
            <div className="detail-info">
              <span className="detail-cat">{product.category}</span>
              <h2 className="detail-title">{product.title}</h2>
              <div className="detail-meta-row">
                <span className="detail-price">${product.price}</span>
                <Stars rating={product.rating?.rate}/>
                <span className="stock-badge">
                  {product.rating?.count ?? 0} reviews
                </span>
              </div>
              <p className="detail-desc">{product.description}</p>
              <table className="spec-table">
                <tbody>
                  <tr><td>Category</td><td>{capitalize(product.category)}</td></tr>
                  <tr><td>Rating</td><td>{product.rating?.rate ?? "—"} / 5</td></tr>
                  <tr><td>Reviews</td><td>{product.rating?.count ?? "—"}</td></tr>
                  <tr><td>Price</td><td>${product.price}</td></tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      <div className="footer">Field Catalog — every specimen cross-referenced, nothing embellished.</div>
    </div>
  );
}

/* ---------- App / Router ---------- */
export default function App(){
  const route = useHashRoute();
  return (
    <div className="app">
      {route.name === "detail"
        ? <DetailPage id={route.id}/>
        : <ListPage/>}
    </div>
  );
}