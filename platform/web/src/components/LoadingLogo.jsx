// The animated loading logo, matching the static boot screen in index.html (whose .boot
// styles show the light or dark file for html.dark). Used by the lazy pages' Suspense
// fallback and GameLoading.
export default function LoadingLogo({ label }) {
    return (
        <div className="boot" role="progressbar" aria-label={label}>
            <img className="logo-light" src="/loading-logo.svg" alt="" />
            <img className="logo-dark" src="/loading-logo-dark.svg" alt="" />
        </div>
    );
}
