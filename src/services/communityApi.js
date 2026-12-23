import { travelApi } from './travelApi'

const root = '/community/posts'
const postPath = (id) => root + '/' + encodeURIComponent(id)
const commentsPath = (post, id) =>
  postPath(post) + '/comments' + (id ? '/' + encodeURIComponent(id) : '')
const request = (path, method, body, signal) => travelApi.request(path, method, body, signal, false)

export const communityApi = {
  posts: (filters, signal) =>
    request(root + '?' + new URLSearchParams(filters), 'GET', undefined, signal),
  post: (id, signal) => request(postPath(id), 'GET', undefined, signal),
  savePost: (id, input) => request(id ? postPath(id) : root, id ? 'PUT' : 'POST', input),
  deletePost: (id) => request(postPath(id), 'DELETE'),
  saveComment: (post, id, input) => request(commentsPath(post, id), id ? 'PUT' : 'POST', input),
  deleteComment: (post, id) => request(commentsPath(post, id), 'DELETE'),
  selectComment: (post, commentId) => request(postPath(post) + '/accepted', 'PUT', { commentId }),
  likePost: (post, liked) => request(postPath(post) + '/like', 'PUT', { liked }),
  likeComment: (post, id, liked) => request(commentsPath(post, id) + '/like', 'PUT', { liked }),
}
