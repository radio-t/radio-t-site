package proc

import (
	"bytes"
	"fmt"
	"io"
	"log"
	"net/http"
	"os"
	"path/filepath"
	"regexp"
	"slices"
	"strconv"
	"strings"
	"text/template"

	"github.com/russross/blackfriday/v2"
	"golang.org/x/net/html"
)

// RSSGenerator is a primary struct for RSS generation.
type RSSGenerator struct {
	Client          HTTPClient
	BaseURL         string // BaseURL is a base URL for posts https://radio-t.com
	BaseArchiveURL  string // BaseArchiveURL is a base URL for mp3 files http://archive.rucast.net/radio-t/media"
	BaseCdnURL      string // BaseCdnURL is a base URL for mp3 files https://cdn.rucast.net"
	RssRootLocation string // RssRootLocation is a root location for rss files /srv/hugo/public
}

// FeedConfig represents a feed configuration for generating an RSS feed.
type FeedConfig struct {
	Name            string
	Title           string
	Image           string
	Count           int // max number of items in feed; 0 means unlimited
	Size            bool
	FeedSubtitle    string
	FeedDescription string
	Verbose         bool
}

// ItemData is the struct for each item in the feed
type ItemData struct {
	Title          string
	Description    string
	URL            string
	GUID           string
	Date           string
	Summary        string
	Image          string
	EnclosureURL   string
	FileSize       int
	ItunesSubtitle string
}

// FeedData is the struct that matches the placeholders in the rssTemplate
type FeedData struct {
	FeedTitle       string
	FeedURL         string
	FeedSubtitle    string
	FeedDescription string
	FeedImage       string
	Items           []ItemData
}

// HTTPClient is an interface that represents an HTTP client, compatible with the standard library.
type HTTPClient interface {
	Do(req *http.Request) (*http.Response, error)
}

// MakeFeed generates an RSS feed based on the given feed configuration and posts.
// It prepares the data for the RSS template by iterating through the posts and populating the feedData structure.
// Then, it parses and executes the RSS template using the feedData.
func (g *RSSGenerator) MakeFeed(feedCfg FeedConfig, posts []Post) (FeedData, error) {
	log.Printf("[DEBUG] make feed %q", feedCfg.Name)
	// preparing data for the template
	feedData := FeedData{
		FeedTitle:       feedCfg.Title,
		FeedURL:         g.BaseURL,
		FeedSubtitle:    feedCfg.FeedSubtitle,
		FeedDescription: feedCfg.FeedDescription,
		FeedImage:       feedCfg.Image,
		Items:           make([]ItemData, 0),
	}

	for _, post := range posts {
		if feedCfg.Count > 0 && len(feedData.Items) >= feedCfg.Count {
			break
		}
		if _, ok := post.Config["categories"]; !ok {
			continue
		}

		categories, ok := post.Config["categories"].([]any)
		if !ok || !slices.Contains(categories, "podcast") {
			continue
		}

		// populate ItemData for each post
		item, err := g.createItemData(feedCfg, post)
		if err != nil {
			return FeedData{}, fmt.Errorf("error creating item data: %v", err)
		}
		feedData.Items = append(feedData.Items, item)
		if feedCfg.Verbose {
			log.Printf("[INFO] added %q to feed", item.Title)
		}
	}
	log.Printf("[INFO] total items in feed %q: %d", feedCfg.Name, len(feedData.Items))
	return feedData, nil
}

// Save parses the RSS template and execute it using the given feedData.
// The resulting RSS feed is saved to the given file path.
func (g *RSSGenerator) Save(feedCfg FeedConfig, data FeedData) error {
	savePath := filepath.Join(g.RssRootLocation, feedCfg.Name+".rss")
	log.Printf("[INFO] save feed %s to %s", feedCfg.Name, savePath)

	tmpl, err := template.New("rss").Parse(rssTemplate)
	if err != nil {
		return fmt.Errorf("error parsing template: %v", err)
	}

	file, err := os.Create(savePath) //nolint:gosec // path constructed from config, not user input
	if err != nil {
		return fmt.Errorf("error creating file: %v", err)
	}
	defer func() { _ = file.Close() }()
	if err := tmpl.Execute(file, data); err != nil {
		return fmt.Errorf("error executing template: %v", err)
	}
	return nil
}

// createItemData prepares the ItemData for each post.
func (g *RSSGenerator) createItemData(feed FeedConfig, post Post) (ItemData, error) {
	date := post.CreatedAt.Format("Mon, 02 Jan 2006 15:04:05 MST")
	filesize := 0
	if feed.Size { // feed.Size indicates mp3 file size should be included in the feed
		var err error
		filesize, err = g.getMp3Size(post.Config["filename"].(string) + ".mp3")
		if err != nil {
			return ItemData{}, fmt.Errorf("error getting mp3 size: %v", err)
		}
	}

	// first, extract timestamps from markdown for YouTube format
	markdownTimestampRegex := regexp.MustCompile(`- (.*?) - \*(\d{2}:\d{2}:\d{2})\*\.?`)
	var youtubeChapters []string
	matches := markdownTimestampRegex.FindAllStringSubmatch(post.Data, -1)
	for _, match := range matches {
		topic := match[1]
		timestamp := match[2]

		// check if topic is a markdown link and convert to HTML
		linkRegex := regexp.MustCompile(`\[(.*?)\]\((.*?)\)`)
		if linkMatch := linkRegex.FindStringSubmatch(topic); linkMatch != nil {
			// convert markdown link to HTML: [text](url) -> <a href="url">text</a>
			topic = `<a href="` + linkMatch[2] + `">` + linkMatch[1] + `</a>`
		}

		// format: "HH:MM:SS Topic"
		youtubeChapters = append(youtubeChapters, fmt.Sprintf("%s %s", timestamp, topic))
	}

	renderer := blackfriday.NewHTMLRenderer(blackfriday.HTMLRendererParameters{Flags: blackfriday.UseXHTML})
	data := blackfriday.Run([]byte(post.Data), blackfriday.WithRenderer(renderer))
	postDescriptionHTML := string(data)
	postDescriptionHTML = strings.TrimSuffix(postDescriptionHTML, "\n")

	// create description with YouTube chapters format
	var rssDescriptionHTML string
	if len(youtubeChapters) > 0 {
		// remove the HTML list with timestamps from the original HTML
		// find and remove <ul>...</ul> that contains the timestamps (non-greedy match)
		ulRegex := regexp.MustCompile(`<ul>[\s\S]*?</ul>`)
		cleanedHTML := ulRegex.ReplaceAllString(postDescriptionHTML, "")

		// YouTube chapters with HTML line breaks
		chaptersText := strings.Join(youtubeChapters, "<br>\n")

		// combine chapters with remaining HTML (image and audio links)
		rssDescriptionHTML = chaptersText + "\n" + cleanedHTML
		rssDescriptionHTML = strings.TrimSpace(rssDescriptionHTML)
	} else {
		rssDescriptionHTML = strings.Replace(postDescriptionHTML, "<ul>", "<p><em>Темы</em><ul>", 1)
		rssDescriptionHTML = strings.Replace(rssDescriptionHTML, "</ul>", "</ul></p>", 1)
		rssDescriptionHTML = strings.TrimSuffix(rssDescriptionHTML, "\n")
	}

	fixedURL := post.URL
	fixedURL = strings.Replace(fixedURL, "//p", "/p", 1)
	guid := strings.Replace(fixedURL, "/podcast-", "//podcast-", 1) // to match the old feed guid

	res := ItemData{
		Description:  rssDescriptionHTML,
		URL:          fixedURL,
		GUID:         guid,
		Date:         date,
		Summary:      postDescriptionHTML,
		EnclosureURL: fmt.Sprintf("%s/%s.mp3", g.BaseCdnURL, post.Config["filename"]),
		FileSize:     filesize,
	}

	if r, ok := post.Config["title"].(string); ok {
		res.Title = r
	}
	if r, ok := post.Config["image"].(string); ok {
		res.Image = r
	}

	if r, err := g.htmlToPlainText(postDescriptionHTML); err == nil {
		res.ItunesSubtitle = r
		if len([]rune(r)) > 240 {
			res.ItunesSubtitle = string([]rune(r)[:240]) + "..."
		}
		res.ItunesSubtitle = g.cleanStringForXML(res.ItunesSubtitle)
	} else {
		log.Printf("[WARN] error converting HTML to plain text: %v", err)
	}

	return res, nil
}

// getMp3Size returns the size of remote mp3 file in bytes
func (g *RSSGenerator) getMp3Size(mp3File string) (int, error) {
	url := strings.TrimSuffix(g.BaseArchiveURL, "/") + "/" + mp3File
	req, err := http.NewRequest("HEAD", url, http.NoBody)
	if err != nil {
		return 0, fmt.Errorf("error creating request: %v", err)
	}

	resp, err := g.Client.Do(req)
	if err != nil {
		return 0, fmt.Errorf("error getting response for %s: %v", req.URL, err)
	}
	defer func(body io.Closer) { _ = body.Close() }(resp.Body)
	if resp.StatusCode == http.StatusOK {
		// check if Content-Length header is available
		if size, ok := resp.Header["Content-Length"]; ok && len(size) > 0 {
			sizeBytes, parseErr := strconv.Atoi(size[0])
			if parseErr != nil {
				return 0, fmt.Errorf("error converting content length %s to int: %v", size[0], parseErr)
			}
			return sizeBytes, nil
		}
	}

	// if no Content-Length header from HEAD request, try GET request
	req, err = http.NewRequest("GET", url, http.NoBody)
	if err != nil {
		return 0, fmt.Errorf("error creating request: %v", err)
	}
	resp, err = g.Client.Do(req)
	if err != nil {
		return 0, fmt.Errorf("error getting response for %s: %v", req.URL, err)
	}
	defer func(body io.Closer) { _ = body.Close() }(resp.Body)
	if resp.StatusCode != http.StatusOK {
		return 0, fmt.Errorf("unexpected status code %d for %s", resp.StatusCode, req.URL)
	}
	return int(max(resp.ContentLength, 0)), nil // -1 means unknown; feeds write 0 for an unknown length
}

// htmlToPlainText converts HTML content to plain text
func (g *RSSGenerator) htmlToPlainText(htmlContent string) (string, error) {
	doc, err := html.Parse(strings.NewReader(htmlContent))
	if err != nil {
		return "", err
	}

	var b bytes.Buffer
	var f func(*html.Node)
	f = func(n *html.Node) {
		if n.Type == html.TextNode {
			b.WriteString(n.Data)
		}
		for c := n.FirstChild; c != nil; c = c.NextSibling {
			f(c)
		}
	}
	f(doc)

	res := strings.ReplaceAll(b.String(), "\n", " ")
	res = strings.Replace(res, "аудио • лог чата", "", 1) // remove suffix "аудио • лог чата" from the description
	res = strings.TrimSpace(res)

	return res, nil
}

// xmlEscaper replaces characters special to XML with their entity references in a single pass,
// so the entities it produces are not escaped again
var xmlEscaper = strings.NewReplacer(
	"&", "&amp;",
	"<", "&lt;",
	">", "&gt;",
	`"`, "&quot;",
	"'", "&apos;",
)

func (g *RSSGenerator) cleanStringForXML(input string) string {
	return xmlEscaper.Replace(input)
}
