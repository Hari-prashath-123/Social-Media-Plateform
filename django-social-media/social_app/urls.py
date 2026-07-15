from django.urls import path

from . import views

urlpatterns = [
    path('', views.index, name='index'),
    path('api/auth/me', views.api_me, name='api_me'),
    path('api/auth/register', views.api_register, name='api_register'),
    path('api/auth/login', views.api_login, name='api_login'),
    path('api/auth/logout', views.api_logout, name='api_logout'),
    path('api/users', views.api_users, name='api_users'),
    path('api/feed', views.api_feed, name='api_feed'),
    path('api/profile/<int:user_id>', views.api_profile, name='api_profile'),
    path('api/posts', views.api_create_post, name='api_create_post'),
    path('api/posts/<int:post_id>', views.api_post_detail, name='api_post_detail'),
    path('api/posts/<int:post_id>/comments', views.api_add_comment, name='api_add_comment'),
    path('api/posts/<int:post_id>/like', views.api_toggle_like, name='api_toggle_like'),
    path('api/users/<int:user_id>/follow', views.api_toggle_follow, name='api_toggle_follow'),
]