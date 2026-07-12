macro_rules! cols { () => { "id, name" } }
fn main() {
    let _s: &'static str = concat!("select ", cols!(), " from test");
}
