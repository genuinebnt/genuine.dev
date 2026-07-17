-- Wiki/book chapters store their tree placement in documents.metadata.wiki
-- (book/parent/order — see domain::document's doc comment), not a separate
-- table, mirroring how series membership already works. This index backs the
-- "everything in this book" query (repo::list_book_flat) and the reorder
-- statement's WHERE clause.

create index documents_wiki_book_idx on documents ((metadata -> 'wiki' ->> 'book'))
    where kind = 'wiki';
