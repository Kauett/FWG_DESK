FROM nginx:alpine

# Remove default Nginx configuration
RUN rm -f /etc/nginx/conf.d/default.conf

# Create static and media mount directories
RUN mkdir -p /var/www/static /var/www/media

# Copy custom reverse proxy configuration
COPY nginx.conf /etc/nginx/nginx.conf

EXPOSE 80

CMD ["nginx", "-g", "daemon off;"]
