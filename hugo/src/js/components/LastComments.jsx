import { h } from '../dom';
import { fetchJSON } from '../http-get';
import { formatDateTime, timeAgo } from '../dates';
import { getTextSnippet } from '../utils';
const COMMENT_NODE_CLASSNAME_PREFIX = 'remark42__comment-';

function Comment({ comment }) {
  const date = new Date(comment.time);
  const href = `${new URL(comment.locator.url).pathname}#${COMMENT_NODE_CLASSNAME_PREFIX}${
    comment.id
  }`;

  return (
    <div className="last-comments-list-item">
      <div className="mb-3 text-content">
        <a href={href}>{comment.title}</a>
        <small className="text-muted"> &rarr;</small>
      </div>
      <div className="mb-2 media last-comments-header align-items-center">
        <div className="last-comments-avatar mr-2">
          {comment.user.picture && (
            <img
              className="last-comments-avatar-image"
              src={comment.user.picture}
              alt=""
              loading="lazy"
              width={28}
              height={28}
            />
          )}
        </div>
        <div className="media-body">
          <h5 className="m-0 small font-weight-bold">
            {comment.user.name}
            {comment.user.verified && <div className="last-comments-comment__verification" />}
          </h5>
          <a href={href} title={formatDateTime(date)} className="small text-muted">
            {timeAgo(date)}
          </a>
        </div>
      </div>
      <div className="last-comments-text">
        <a href={href}>{getTextSnippet(comment.text)}</a>
      </div>
    </div>
  );
}

// renders the latest comments into `el`, refreshed on every page navigation
export default function renderLastComments(el) {
  const update = async () => {
    try {
      const data = await fetchJSON('https://remark42.radio-t.com/api/v1/last/30?site=radiot', {
        fresh: true,
      });
      el.textContent = ''; // not replaceChildren(): needs Chrome 86 / Firefox 78
      el.append(
        <div className="last-comments-list">
          {data.map((comment) => (
            <Comment comment={comment} key={comment.id} />
          ))}
        </div>
      );
    } catch (e) {
      // keep what is shown
    }
  };
  el.textContent = '';
  el.append(<div className="last-comments-list" />);
  update();
  document.addEventListener('nav:visit', update);
}
