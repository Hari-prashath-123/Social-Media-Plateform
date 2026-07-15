import json

from django.contrib.auth import authenticate, login, logout
from django.contrib.auth.models import User
from django.db import IntegrityError
from django.http import JsonResponse
from django.shortcuts import render
from django.views.decorators.csrf import ensure_csrf_cookie
from django.views.decorators.http import require_http_methods

from .models import Comment, Follow, Like, Post, Profile


def json_body(request):
    if not request.body:
      return {}
    return json.loads(request.body.decode('utf-8'))


def demo_password(username):
    return 'demo123' if username in {'ava', 'noah', 'mia'} else 'password123'


def bootstrap_demo_data():
    if User.objects.filter(username='ava').exists():
        return

    users = [
        ('Ava Stone', 'ava', 'Designing products and building in public.'),
        ('Noah Reed', 'noah', 'Full-stack builder. Coffee first, code second.'),
        ('Mia Chen', 'mia', 'Sharing experiments, lessons, and small wins.'),
    ]

    created_users = []
    for display_name, username, bio in users:
        user = User.objects.create_user(username=username, password=demo_password(username))
        profile = user.profile
        profile.display_name = display_name
        profile.bio = bio
        profile.save()
        created_users.append(user)

    posts = [
        (created_users[0], 'Launching a Django version of the mini social app today. Auth, posts, comments, likes, and follows are all wired together.'),
        (created_users[1], 'Built the first pass with Django sessions and the ORM. It keeps the feature set compact and obvious.'),
        (created_users[2], 'The cleanest prototype is the one you can still understand tomorrow.'),
    ]

    for author, content in posts:
        Post.objects.create(author=author, content=content)


def ensure_profile(user):
    profile, _ = Profile.objects.get_or_create(user=user, defaults={'display_name': user.username})
    return profile


def require_user(request):
    if not request.user.is_authenticated:
        return JsonResponse({'error': 'Authentication required.'}, status=401)
    return None


def serialize_user(user, current_user=None):
    profile = ensure_profile(user)
    return {
        'id': user.id,
        'name': profile.display_name or user.username,
        'username': user.username,
        'bio': profile.bio,
        'avatar': profile.avatar,
        'posts_count': user.posts.count(),
        'followers_count': user.follower_relations.count(),
        'following_count': user.following_relations.count(),
        'is_following': bool(current_user and Follow.objects.filter(follower=current_user, following=user).exists()),
    }


def serialize_comment(comment):
    return {
        'id': comment.id,
        'postId': comment.post_id,
        'userId': comment.author_id,
        'content': comment.content,
        'createdAt': comment.created_at.isoformat(),
        'author': {
            'id': comment.author_id,
            'name': ensure_profile(comment.author).display_name or comment.author.username,
            'username': comment.author.username,
        },
    }


def serialize_post(post, current_user=None):
    profile = ensure_profile(post.author)
    likes_count = post.likes.count()
    comments_count = post.comments.count()
    liked = bool(current_user and Like.objects.filter(user=current_user, post=post).exists())
    following = bool(current_user and Follow.objects.filter(follower=current_user, following=post.author).exists())

    return {
        'id': post.id,
        'userId': post.author_id,
        'content': post.content,
        'createdAt': post.created_at.isoformat(),
        'updatedAt': post.updated_at.isoformat(),
        'author': {
            'id': post.author_id,
            'name': profile.display_name or post.author.username,
            'username': post.author.username,
            'bio': profile.bio,
            'avatar': profile.avatar,
        },
        'likesCount': likes_count,
        'commentsCount': comments_count,
        'likedByCurrentUser': liked,
        'followingAuthor': following,
        'ownsPost': bool(current_user and post.author_id == current_user.id),
    }


@ensure_csrf_cookie
def index(request):
    bootstrap_demo_data()
    return render(request, 'social_app/index.html')


@require_http_methods(['GET'])
def api_me(request):
    if not request.user.is_authenticated:
        return JsonResponse({'user': None}, status=200)

    return JsonResponse({'user': serialize_user(request.user, request.user)})


@require_http_methods(['POST'])
def api_register(request):
    data = json_body(request)
    name = (data.get('name') or '').strip()
    username = (data.get('username') or '').strip()
    password = data.get('password') or ''

    if not name or not username or not password:
        return JsonResponse({'error': 'Name, username, and password are required.'}, status=400)

    try:
        user = User.objects.create_user(username=username, password=password)
    except IntegrityError:
        return JsonResponse({'error': 'Username already exists.'}, status=400)

    profile = ensure_profile(user)
    profile.display_name = name
    profile.save()
    login(request, user)

    return JsonResponse({'user': serialize_user(user, user)})


@require_http_methods(['POST'])
def api_login(request):
    data = json_body(request)
    username = (data.get('username') or '').strip()
    password = data.get('password') or ''

    user = authenticate(request, username=username, password=password)
    if not user:
        return JsonResponse({'error': 'Invalid username or password.'}, status=400)

    login(request, user)
    return JsonResponse({'user': serialize_user(user, user)})


@require_http_methods(['POST'])
def api_logout(request):
    logout(request)
    return JsonResponse({'ok': True})


@require_http_methods(['GET'])
def api_users(request):
    auth_error = require_user(request)
    if auth_error:
        return auth_error

    users = [serialize_user(user, request.user) for user in User.objects.order_by('id')]
    return JsonResponse({'users': users})


@require_http_methods(['GET'])
def api_feed(request):
    auth_error = require_user(request)
    if auth_error:
        return auth_error

    posts = Post.objects.select_related('author').prefetch_related('comments__author', 'likes')
    serialized_posts = [serialize_post(post, request.user) for post in posts]

    comments_by_post = {}
    for post in posts:
        comments_by_post[str(post.id)] = [serialize_comment(comment) for comment in post.comments.all()]

    return JsonResponse({'posts': serialized_posts, 'commentsByPost': comments_by_post})


@require_http_methods(['GET'])
def api_profile(request, user_id):
    auth_error = require_user(request)
    if auth_error:
        return auth_error

    try:
        user = User.objects.get(id=user_id)
    except User.DoesNotExist:
        return JsonResponse({'error': 'Profile not found.'}, status=404)

    profile = serialize_user(user, request.user)
    posts = [serialize_post(post, request.user) for post in user.posts.all()]
    return JsonResponse({'profile': profile, 'posts': posts})


@require_http_methods(['POST'])
def api_create_post(request):
    auth_error = require_user(request)
    if auth_error:
        return auth_error

    data = json_body(request)
    content = (data.get('content') or '').strip()
    if not content:
        return JsonResponse({'error': 'Content is required.'}, status=400)

    post = Post.objects.create(author=request.user, content=content)
    return JsonResponse({'id': post.id}, status=201)


@require_http_methods(['PATCH', 'DELETE'])
def api_post_detail(request, post_id):
    auth_error = require_user(request)
    if auth_error:
        return auth_error

    try:
        post = Post.objects.get(id=post_id)
    except Post.DoesNotExist:
        return JsonResponse({'error': 'Post not found.'}, status=404)

    if post.author_id != request.user.id:
        return JsonResponse({'error': 'You can only edit your own posts.'}, status=403)

    if request.method == 'DELETE':
        post.delete()
        return JsonResponse({'deleted': True})

    data = json_body(request)
    content = (data.get('content') or '').strip()
    if not content:
        return JsonResponse({'error': 'Content is required.'}, status=400)

    post.content = content
    post.save(update_fields=['content', 'updated_at'])
    return JsonResponse({'post': serialize_post(post, request.user)})


@require_http_methods(['POST'])
def api_add_comment(request, post_id):
    auth_error = require_user(request)
    if auth_error:
        return auth_error

    try:
        post = Post.objects.get(id=post_id)
    except Post.DoesNotExist:
        return JsonResponse({'error': 'Post not found.'}, status=404)

    data = json_body(request)
    content = (data.get('content') or '').strip()
    if not content:
        return JsonResponse({'error': 'Content is required.'}, status=400)

    comment = Comment.objects.create(post=post, author=request.user, content=content)
    return JsonResponse({'id': comment.id}, status=201)


@require_http_methods(['POST'])
def api_toggle_like(request, post_id):
    auth_error = require_user(request)
    if auth_error:
        return auth_error

    try:
        post = Post.objects.get(id=post_id)
    except Post.DoesNotExist:
        return JsonResponse({'error': 'Post not found.'}, status=404)

    like = Like.objects.filter(user=request.user, post=post)
    if like.exists():
        like.delete()
        return JsonResponse({'liked': False})

    Like.objects.create(user=request.user, post=post)
    return JsonResponse({'liked': True})


@require_http_methods(['POST'])
def api_toggle_follow(request, user_id):
    auth_error = require_user(request)
    if auth_error:
        return auth_error

    if request.user.id == user_id:
        return JsonResponse({'error': 'You cannot follow yourself.'}, status=400)

    try:
        target = User.objects.get(id=user_id)
    except User.DoesNotExist:
        return JsonResponse({'error': 'Target user not found.'}, status=404)

    relationship = Follow.objects.filter(follower=request.user, following=target)
    if relationship.exists():
        relationship.delete()
        return JsonResponse({'following': False})

    Follow.objects.create(follower=request.user, following=target)
    return JsonResponse({'following': True})