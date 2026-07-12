import re

with open("backend/src/infra/repo.rs", "r") as f:
    content = f.read()

# Replace consts with macros
content = re.sub(
    r'const SELECT_COLS:\s*&str\s*=\s*"id, slug, kind, title, summary, body_markdown, \\\s*body_html, reading_min, status, cover_image, metadata, published_at";',
    'macro_rules! select_cols {\n    () => { "id, slug, kind, title, summary, body_markdown, body_html, reading_min, status, cover_image, metadata, published_at" }\n}',
    content
)

content = re.sub(
    r'const REVISION_COLS:\s*&str\s*=\s*"id, title, summary, body_markdown, cover_image, status, metadata, created_at";',
    'macro_rules! revision_cols {\n    () => { "id, title, summary, body_markdown, cover_image, status, metadata, created_at" }\n}',
    content
)

# Replace formatting inside sqlx::query_as
content = re.sub(
    r'&\s*format!\(\s*"select \{SELECT_COLS\}([^"]+)"\s*\)',
    r'concat!("select ", select_cols!(), "\1")',
    content
)

content = re.sub(
    r'&\s*format!\(\s*"select \{REVISION_COLS\}([^"]+)"\s*\)',
    r'concat!("select ", revision_cols!(), "\1")',
    content
)

# Fix page_view_breakdown
old_page_view = """    let sql = format!(
        "select {column} as label, count(*)::int8 as views from page_views \\
         where occurred_at >= $1 and occurred_at < $2 and {column} is not null \\
         group by 1 order by views desc limit $3"
    );
    let rows = sqlx::query_as::<_, (String, i64)>(&sql)"""

new_page_view = """    let sql = match column {
        "path" => "select path as label, count(*)::int8 as views from page_views where occurred_at >= $1 and occurred_at < $2 and path is not null group by 1 order by views desc limit $3",
        "referrer_class" => "select referrer_class as label, count(*)::int8 as views from page_views where occurred_at >= $1 and occurred_at < $2 and referrer_class is not null group by 1 order by views desc limit $3",
        "device" => "select device as label, count(*)::int8 as views from page_views where occurred_at >= $1 and occurred_at < $2 and device is not null group by 1 order by views desc limit $3",
        "country" => "select country as label, count(*)::int8 as views from page_views where occurred_at >= $1 and occurred_at < $2 and country is not null group by 1 order by views desc limit $3",
        "referrer_host" => "select referrer_host as label, count(*)::int8 as views from page_views where occurred_at >= $1 and occurred_at < $2 and referrer_host is not null group by 1 order by views desc limit $3",
        _ => return Ok(vec![]),
    };
    let rows = sqlx::query_as::<_, (String, i64)>(sql)"""

content = content.replace(old_page_view, new_page_view)

with open("backend/src/infra/repo.rs", "w") as f:
    f.write(content)
