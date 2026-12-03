source "https://rubygems.org"

# Pins Jekyll, the Cayman theme, and the plugins this site uses
# (jekyll-feed, jekyll-redirect-from, jekyll-seo-tag) to the versions
# GitHub Pages runs in production.
gem "github-pages", group: :jekyll_plugins

# Windows does not include zoneinfo files, so bundle the tzinfo-data gem
# and associated library.
install_if -> { RUBY_PLATFORM =~ %r!mingw|mswin|java! } do
  gem "tzinfo", "~> 1.2"
  gem "tzinfo-data"
end

# Performance-booster for watching directories on Windows
gem "wdm", "~> 0.1.0", :install_if => Gem.win_platform?
