package route

import (
	"fmt"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestPDF(t *testing.T) {
	const pdf = "%PDF-1.7\nfixture"
	upstream := httptest.NewTLSServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path != "/api/openapi/resumes/example/pdf" || r.Header.Get("x-api-key") != "fixture" || r.Header.Get("Accept") != "application/pdf" {
			t.Error("unexpected upstream request")
		}
		_, _ = fmt.Fprint(w, pdf)
	}))
	defer upstream.Close()
	t.Setenv("RXRESUME_API_KEY", "fixture")
	t.Setenv("RXRESUME_RESUME_ID", "example")
	t.Setenv("RXRESUME_BASE_URL", upstream.URL)

	for _, tc := range []struct{ query, disposition string }{{"", "inline"}, {"?download", "attachment"}} {
		w := httptest.NewRecorder()
		servePDF(w, httptest.NewRequest(http.MethodGet, "/api/resume/pdf"+tc.query, nil), upstream.Client())
		if w.Code != http.StatusOK || w.Body.String() != pdf ||
			w.Header().Get("Content-Disposition") != tc.disposition+`; filename="Oleh Vanin CV.pdf"` ||
			w.Header().Get("Content-Type") != "application/pdf" ||
			w.Header().Get("Cache-Control") != "public, max-age=3600, s-maxage=21600, stale-while-revalidate=86400" {
			t.Fatalf("unexpected %s response: %d %v", tc.disposition, w.Code, w.Header())
		}
	}
}

func TestPDFErrors(t *testing.T) {
	for _, tc := range []struct {
		name string
		key  string
		send http.HandlerFunc
		want int
	}{
		{"missing key", "", func(http.ResponseWriter, *http.Request) { t.Error("unexpected fetch") }, 500},
		{"invalid PDF", "fixture", func(w http.ResponseWriter, _ *http.Request) { _, _ = fmt.Fprint(w, "private upstream response") }, 502},
		{"redirect", "fixture", func(w http.ResponseWriter, r *http.Request) {
			if r.URL.Path == "/other" {
				t.Error("redirect followed")
			}
			http.Redirect(w, r, "/other", http.StatusFound)
		}, 502},
		{"oversized stream", "fixture", func(w http.ResponseWriter, _ *http.Request) {
			w.(http.Flusher).Flush()
			_, _ = fmt.Fprint(w, "%PDF-", strings.Repeat("x", maxPDFBytes))
		}, 502},
	} {
		t.Run(tc.name, func(t *testing.T) {
			upstream := httptest.NewTLSServer(tc.send)
			defer upstream.Close()
			t.Setenv("RXRESUME_BASE_URL", upstream.URL)
			t.Setenv("RXRESUME_API_KEY", tc.key)
			client := upstream.Client()
			client.CheckRedirect = resumeClient.CheckRedirect
			w := httptest.NewRecorder()
			servePDF(w, httptest.NewRequest(http.MethodGet, "/api/resume/pdf", nil), client)
			if w.Code != tc.want || w.Header().Get("Cache-Control") != "no-store" ||
				w.Header().Get("X-Content-Type-Options") != "nosniff" || strings.Contains(w.Body.String(), "private") {
				t.Fatalf("unexpected failure response: %d %v", w.Code, w.Header())
			}
		})
	}
}
