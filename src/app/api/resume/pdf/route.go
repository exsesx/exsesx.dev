// Package route serves the CV PDF at /api/resume/pdf, proxied from RXResume.
package route

import (
	"bytes"
	_ "embed"
	"encoding/json"
	"io"
	"net/http"
	"net/url"
	"os"
	"strconv"
	"time"
)

const maxPDFBytes = 10 << 20

// download.json is shared with SITE_PROFILE in src/lib/site-profile.ts, so the CV filename has one source.
//
//go:embed download.json
var downloadJSON []byte

var resume = func() (profile struct {
	Path     string `json:"path"`
	Filename string `json:"filename"`
}) {
	if err := json.Unmarshal(downloadJSON, &profile); err != nil || profile.Filename == "" {
		panic("route: download.json must define a filename")
	}

	return profile
}()

var resumeClient = &http.Client{
	Timeout: 10 * time.Second,
	CheckRedirect: func(*http.Request, []*http.Request) error {
		return http.ErrUseLastResponse
	},
}

func GET(w http.ResponseWriter, r *http.Request) {
	servePDF(w, r, resumeClient)
}

func servePDF(w http.ResponseWriter, r *http.Request, client *http.Client) {
	w.Header().Set("X-Content-Type-Options", "nosniff")
	key := os.Getenv("RXRESUME_API_KEY")
	if key == "" {
		writeError(w, http.StatusInternalServerError, "Resume PDF is not configured")
		return
	}

	pdf, ok := fetchPDF(r, client, key)
	if !ok {
		writeError(w, http.StatusBadGateway, "Unable to fetch the latest resume PDF")
		return
	}

	disposition := "inline"
	if r.URL.Query().Has("download") {
		disposition = "attachment"
	}

	w.Header().Set("Content-Type", "application/pdf")
	w.Header().Set("Content-Length", strconv.Itoa(len(pdf)))
	w.Header().Set("Content-Disposition", disposition+`; filename="`+resume.Filename+`"`)
	w.Header().Set("Cache-Control", "public, max-age=3600, s-maxage=21600, stale-while-revalidate=86400")
	// A failed write means the client disconnected; there is no one left to tell.
	_, _ = w.Write(pdf)
}

func fetchPDF(r *http.Request, client *http.Client, key string) ([]byte, bool) {
	base := os.Getenv("RXRESUME_BASE_URL")
	if base == "" {
		base = "https://rxresu.me"
	}

	u, err := url.Parse(base)
	if err != nil || u.Scheme != "https" || u.Host == "" || u.User != nil {
		return nil, false
	}

	id := os.Getenv("RXRESUME_RESUME_ID")
	if id == "" {
		id = "019befbe-521d-71d8-ad3b-f1610eda247a"
	}

	target, err := u.Parse("/api/openapi/resumes/" + url.PathEscape(id) + "/pdf")
	if err != nil {
		return nil, false
	}

	req, err := http.NewRequestWithContext(r.Context(), http.MethodGet, target.String(), nil)
	if err != nil {
		return nil, false
	}

	req.Header.Set("Accept", "application/pdf")
	req.Header.Set("x-api-key", key)
	res, err := client.Do(req)
	if err != nil {
		return nil, false
	}
	defer func() { _ = res.Body.Close() }()

	if res.StatusCode < 200 || res.StatusCode >= 300 || res.ContentLength > maxPDFBytes {
		return nil, false
	}

	pdf, err := io.ReadAll(io.LimitReader(res.Body, maxPDFBytes+1))
	return pdf, err == nil && len(pdf) <= maxPDFBytes && bytes.HasPrefix(pdf, []byte("%PDF-"))
}

func writeError(w http.ResponseWriter, status int, message string) {
	w.Header().Set("Content-Type", "application/json")
	w.Header().Set("Cache-Control", "no-store")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(map[string]string{"error": message})
}
