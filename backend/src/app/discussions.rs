//! Reading a post's thread and writing into it. A post gets its Discussion when its first
//! comment is written, not before, so the repository holds no empty threads.

use tokio::sync::Mutex;
use uuid::Uuid;

use crate::app::ports::{DiscussionError, DiscussionHost, ThreadRef, ThreadStore};
use crate::domain::{CommentBody, ReactionKind, RepoName, Thread};

/// The post a thread belongs to, as a new Discussion names it.
pub struct ThreadSubject<'a> {
    pub document_id: Uuid,
    pub title: &'a str,
    pub url: &'a str,
}

pub struct PostThreads<'a, H, S> {
    pub host: &'a H,
    pub store: &'a S,
    pub repo: &'a RepoName,
    /// Held while a thread is opened, so two first comments at once make one Discussion.
    pub opening: &'a Mutex<()>,
}

impl<H: DiscussionHost, S: ThreadStore> PostThreads<'_, H, S> {
    /// The post's thread as `reader` sees it. `None` until somebody has commented.
    pub async fn read(
        &self,
        document_id: Uuid,
        reader: Option<&str>,
    ) -> Result<Option<Thread>, DiscussionError> {
        let Some(known) = self.store.find(document_id, self.repo).await? else {
            return Ok(None);
        };
        let thread = self.host.read_thread(self.repo, &known.id, reader).await?;
        Ok(thread.map(Thread::without_removed))
    }

    /// Posts `body` under the post as `reader`, opening the thread first when there is none.
    pub async fn comment(
        &self,
        reader: &str,
        subject: &ThreadSubject<'_>,
        reply_to: Option<&str>,
        body: &CommentBody,
    ) -> Result<(), DiscussionError> {
        let known = self.store.find(subject.document_id, self.repo).await?;
        if let Some(thread) = &known {
            match self
                .host
                .add_comment(reader, &thread.id, reply_to, body)
                .await
            {
                Err(DiscussionError::ThreadGone) if reply_to.is_none() => {}
                other => return other,
            }
        } else if reply_to.is_some() {
            return Err(DiscussionError::ThreadGone);
        }
        let thread = self.open(subject, known.as_ref()).await?;
        self.host.add_comment(reader, &thread.id, None, body).await
    }

    pub async fn edit(
        &self,
        reader: &str,
        comment_id: &str,
        body: &CommentBody,
    ) -> Result<(), DiscussionError> {
        self.ours(reader, comment_id).await?;
        self.host.edit_comment(reader, comment_id, body).await
    }

    pub async fn delete(&self, reader: &str, comment_id: &str) -> Result<(), DiscussionError> {
        self.ours(reader, comment_id).await?;
        self.host.delete_comment(reader, comment_id).await
    }

    pub async fn react(
        &self,
        reader: &str,
        comment_id: &str,
        kind: ReactionKind,
        on: bool,
    ) -> Result<(), DiscussionError> {
        self.ours(reader, comment_id).await?;
        self.host.set_reaction(reader, comment_id, kind, on).await
    }

    /// A reader names the comment they change, and their token may reach further than this
    /// site: the App is public, so anyone can install it on a repository of their own.
    async fn ours(&self, reader: &str, comment_id: &str) -> Result<(), DiscussionError> {
        let found = self.host.comment_repository(reader, comment_id).await?;
        let repo = self.repo.to_string();
        if found.is_some_and(|name| name.eq_ignore_ascii_case(&repo)) {
            Ok(())
        } else {
            Err(DiscussionError::Refused(
                "that comment is not part of this site".to_owned(),
            ))
        }
    }

    /// A new thread, unless another request opened one since `stale` was read.
    async fn open(
        &self,
        subject: &ThreadSubject<'_>,
        stale: Option<&ThreadRef>,
    ) -> Result<ThreadRef, DiscussionError> {
        let _guard = self.opening.lock().await;
        match self.store.find(subject.document_id, self.repo).await? {
            Some(current) if Some(&current) != stale => return Ok(current),
            _ => {}
        }
        let body = format!("Comments on [{}]({}).", subject.title, subject.url);
        let thread = self
            .host
            .open_thread(self.repo, subject.title, &body)
            .await?;
        self.store
            .remember(subject.document_id, self.repo, &thread)
            .await?;
        Ok(thread)
    }
}

#[cfg(test)]
mod tests {
    use std::collections::HashSet;
    use std::sync::Mutex as StdMutex;

    use super::*;

    #[derive(Default)]
    struct FakeHost {
        opened: StdMutex<u32>,
        deleted: StdMutex<HashSet<String>>,
        posted: StdMutex<Vec<(String, Option<String>)>>,
        /// Comments that were edited, deleted or reacted to.
        changed: StdMutex<Vec<String>>,
    }

    impl DiscussionHost for FakeHost {
        async fn read_thread(
            &self,
            _: &RepoName,
            _: &str,
            _: Option<&str>,
        ) -> Result<Option<Thread>, DiscussionError> {
            Ok(None)
        }

        async fn open_thread(
            &self,
            _: &RepoName,
            _: &str,
            _: &str,
        ) -> Result<ThreadRef, DiscussionError> {
            // Yield so a second writer can run while the first is still opening.
            tokio::task::yield_now().await;
            let mut opened = self.opened.lock().unwrap();
            *opened += 1;
            Ok(ThreadRef {
                id: format!("D_{opened}"),
                url: String::new(),
            })
        }

        async fn add_comment(
            &self,
            _: &str,
            thread_id: &str,
            reply_to: Option<&str>,
            _: &CommentBody,
        ) -> Result<(), DiscussionError> {
            if self.deleted.lock().unwrap().contains(thread_id) {
                return Err(DiscussionError::ThreadGone);
            }
            self.posted
                .lock()
                .unwrap()
                .push((thread_id.to_owned(), reply_to.map(str::to_owned)));
            Ok(())
        }

        /// Comments named `foreign…` live in another repository, `issue…` are not comments.
        async fn comment_repository(
            &self,
            _: &str,
            comment_id: &str,
        ) -> Result<Option<String>, DiscussionError> {
            Ok(match comment_id {
                id if id.starts_with("issue") => None,
                id if id.starts_with("foreign") => Some("stranger/comments".to_owned()),
                _ => Some("Owner/Comments".to_owned()),
            })
        }

        async fn edit_comment(
            &self,
            _: &str,
            id: &str,
            _: &CommentBody,
        ) -> Result<(), DiscussionError> {
            self.changed.lock().unwrap().push(id.to_owned());
            Ok(())
        }

        async fn delete_comment(&self, _: &str, id: &str) -> Result<(), DiscussionError> {
            self.changed.lock().unwrap().push(id.to_owned());
            Ok(())
        }

        async fn set_reaction(
            &self,
            _: &str,
            id: &str,
            _: ReactionKind,
            _: bool,
        ) -> Result<(), DiscussionError> {
            self.changed.lock().unwrap().push(id.to_owned());
            Ok(())
        }
    }

    #[derive(Default)]
    struct FakeStore(StdMutex<Option<ThreadRef>>);

    impl ThreadStore for FakeStore {
        async fn find(&self, _: Uuid, _: &RepoName) -> Result<Option<ThreadRef>, DiscussionError> {
            Ok(self.0.lock().unwrap().clone())
        }

        async fn remember(
            &self,
            _: Uuid,
            _: &RepoName,
            thread: &ThreadRef,
        ) -> Result<(), DiscussionError> {
            *self.0.lock().unwrap() = Some(thread.clone());
            Ok(())
        }
    }

    struct Fixture {
        host: FakeHost,
        store: FakeStore,
        repo: RepoName,
        opening: Mutex<()>,
    }

    impl Fixture {
        fn new() -> Self {
            Self {
                host: FakeHost::default(),
                store: FakeStore::default(),
                repo: RepoName::parse("owner/comments").unwrap(),
                opening: Mutex::new(()),
            }
        }

        fn threads(&self) -> PostThreads<'_, FakeHost, FakeStore> {
            PostThreads {
                host: &self.host,
                store: &self.store,
                repo: &self.repo,
                opening: &self.opening,
            }
        }

        async fn comment(&self, reply_to: Option<&str>) -> Result<(), DiscussionError> {
            let subject = ThreadSubject {
                document_id: Uuid::nil(),
                title: "Queues",
                url: "https://example.test/writing/queues",
            };
            let body = CommentBody::parse("hello").unwrap();
            self.threads()
                .comment("reader-token", &subject, reply_to, &body)
                .await
        }
    }

    #[tokio::test]
    async fn the_first_comment_opens_the_thread_and_the_next_one_reuses_it() {
        let fixture = Fixture::new();

        fixture.comment(None).await.unwrap();
        fixture.comment(None).await.unwrap();

        assert_eq!(*fixture.host.opened.lock().unwrap(), 1);
        assert_eq!(fixture.host.posted.lock().unwrap().len(), 2);
    }

    #[tokio::test]
    async fn two_first_comments_at_once_open_one_thread() {
        let fixture = Fixture::new();

        let (first, second) = tokio::join!(fixture.comment(None), fixture.comment(None));

        first.unwrap();
        second.unwrap();
        assert_eq!(*fixture.host.opened.lock().unwrap(), 1);
    }

    #[tokio::test]
    async fn a_thread_deleted_on_github_is_replaced_by_a_new_one() {
        let fixture = Fixture::new();
        fixture.comment(None).await.unwrap();
        fixture
            .host
            .deleted
            .lock()
            .unwrap()
            .insert("D_1".to_owned());

        fixture.comment(None).await.unwrap();

        let posted = fixture.host.posted.lock().unwrap();
        assert_eq!(posted.last().unwrap().0, "D_2");
    }

    #[tokio::test]
    async fn a_reply_never_opens_a_thread() {
        let fixture = Fixture::new();

        let refused = fixture.comment(Some("DC_1")).await;

        assert!(matches!(refused, Err(DiscussionError::ThreadGone)));
        assert_eq!(*fixture.host.opened.lock().unwrap(), 0);
    }

    #[tokio::test]
    async fn nothing_outside_the_comments_repository_is_ever_changed() {
        let fixture = Fixture::new();
        let threads = fixture.threads();
        let body = CommentBody::parse("hello").unwrap();

        for id in ["foreign-comment", "issue-1"] {
            let outcomes = [
                threads.edit("reader-token", id, &body).await,
                threads.delete("reader-token", id).await,
                threads
                    .react("reader-token", id, ReactionKind::Heart, true)
                    .await,
            ];
            for outcome in outcomes {
                assert!(matches!(outcome, Err(DiscussionError::Refused(_))), "{id}");
            }
        }

        assert!(fixture.host.changed.lock().unwrap().is_empty());
    }

    #[tokio::test]
    async fn a_comment_of_this_site_is_changed_however_the_repository_is_capitalised() {
        let fixture = Fixture::new();

        fixture
            .threads()
            .delete("reader-token", "DC_1")
            .await
            .unwrap();

        assert_eq!(*fixture.host.changed.lock().unwrap(), ["DC_1"]);
    }
}
