FROM alpine:3.22
RUN apk add --no-cache openssh-server \
    && ssh-keygen -A \
    && adduser -D dbrew \
    && echo "dbrew:dbrew" | chpasswd
COPY sshd_config /etc/ssh/sshd_config
EXPOSE 22
CMD ["/usr/sbin/sshd", "-D", "-e"]
